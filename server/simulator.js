'use strict';

const config = require('./config');
const {
  computeScorecard,
  formatBallBadge,
  isLegalDelivery,
  scorePrediction,
} = require('./cricket');
const { mapBallRow, mapMatchRow } = require('./db');
const {
  generateBallCommentary,
  deterministicCommentary,
  generateInningsSummary,
} = require('./ai');

const TEAMS = {
  India: {
    batters: [
      'Rohit Sharma',
      'Yashasvi Jaiswal',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Rishabh Pant',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Axar Patel',
      'Kuldeep Yadav',
      'Jasprit Bumrah',
      'Mohammed Siraj',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Mohammed Siraj',
      'Hardik Pandya',
      'Axar Patel',
      'Kuldeep Yadav',
    ],
  },
  Australia: {
    batters: [
      'Travis Head',
      'David Warner',
      'Mitchell Marsh',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Josh Inglis',
      'Tim David',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ],
    bowlers: [
      'Mitchell Starc',
      'Josh Hazlewood',
      'Pat Cummins',
      'Adam Zampa',
      'Marcus Stoinis',
    ],
  },
};

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught', 'caught', 'run out'];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

class MatchSimulator {
  constructor({ db, hub }) {
    this.db = db;
    this.hub = hub;
    this.timer = null;
    this.paused = false;
    this.resetCountdown = 0; // Ticks to pause on match completion before starting next loop
    this.ensureDemoMatchBootstrapped();
  }

  getMatchRow(matchId) {
    return this.db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  }

  getCycleBalls(matchId, cycle) {
    const rows = this.db
      .prepare('SELECT * FROM balls WHERE match_id = ? AND cycle = ? ORDER BY seq ASC')
      .all(matchId, cycle);
    return rows.map(mapBallRow);
  }

  getBallsSince(matchId, sinceSeq = 0) {
    const rows = this.db
      .prepare('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC')
      .all(matchId, Number(sinceSeq || 0));
    return rows.map(mapBallRow);
  }

  getScorecard(matchId) {
    const row = this.getMatchRow(matchId);
    if (!row) return null;
    const match = mapMatchRow(row);
    const balls = this.getCycleBalls(matchId, match.currentCycle);
    const sc = computeScorecard(match, balls);
    sc.viewers = this.hub ? this.hub.getViewerCount(matchId) : 0;
    sc.simPaused = this.paused;
    return sc;
  }

  getLeaderboard(matchId) {
    const matchRow = this.getMatchRow(matchId);
    if (!matchRow) return [];
    const rows = this.db
      .prepare(
        `SELECT
           u.id AS user_id,
           u.name AS name,
           COALESCE(SUM(p.points), 0) AS points,
           SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END) AS correct,
           SUM(CASE WHEN p.points = 3 THEN 1 ELSE 0 END) AS adjacent,
           COUNT(p.id) AS total_predictions,
           SUM(CASE WHEN p.scored_at IS NOT NULL THEN 1 ELSE 0 END) AS scored_predictions
         FROM predictions p
         JOIN users u ON u.id = p.user_id
         WHERE p.match_id = ?
         GROUP BY u.id, u.name
         ORDER BY points DESC, correct DESC, adjacent DESC, u.name ASC`
      )
      .all(matchId);

    return rows.map((r, idx) => ({
      rank: idx + 1,
      userId: r.user_id,
      name: r.name,
      points: Number(r.points || 0),
      correct: Number(r.correct || 0),
      adjacent: Number(r.adjacent || 0),
      totalPredictions: Number(r.total_predictions || 0),
      scoredPredictions: Number(r.scored_predictions || 0),
      accuracy:
        r.scored_predictions > 0
          ? Math.round((Number(r.correct || 0) / Number(r.scored_predictions)) * 100)
          : 0,
    }));
  }

  ensureDemoMatchBootstrapped() {
    const match = this.getMatchRow('demo');
    if (!match) return;
    if (match.last_seq > 0) return;

    // Pre-seed 2 full overs (12 legal balls) so the scoreboard, Ask the Match,
    // replay feed, and leaderboard are immediately rich on first load.
    const scripted = [
      { runs: 1 },
      { runs: 4 },
      { runs: 0 },
      { runs: 6 },
      { extraType: 'wide', extraRuns: 1 },
      { runs: 2 },
      { runs: 0 },
      // Over 2
      { runs: 4 },
      { runs: 1 },
      { isWicket: true, wicketType: 'caught' },
      { runs: 0 },
      { runs: 2 },
      { runs: 1 },
    ];

    for (const delivery of scripted) {
      this.simulateBall('demo', delivery, { silent: true, skipAi: false });
    }

    // Seed sample fan predictions for overs 1, 2 (scored!) and 3 (pending!)
    const now = new Date().toISOString();
    const insPred = this.db.prepare(
      `INSERT OR IGNORE INTO predictions
        (id, match_id, cycle, user_id, innings, over, bucket, actual_runs, actual_bucket, points, scored_at, created_at)
       VALUES (?, 'demo', 1, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    );
    const seedRows = [
      // Over 1 had 14 runs -> bucket '11+'
      ['seed-p1', 'usr-fan-priya', 1, '11+', 14, '11+', 10, now],
      ['seed-p2', 'usr-fan-arjun', 1, '6-10', 14, '11+', 3, now],
      ['seed-p3', 'usr-fan-kabir', 1, '11+', 14, '11+', 10, now],
      ['seed-p4', 'usr-fan-ananya', 1, '0-5', 14, '11+', 0, now],
      // Over 2 had 8 runs -> bucket '6-10'
      ['seed-p5', 'usr-fan-priya', 2, '6-10', 8, '6-10', 10, now],
      ['seed-p6', 'usr-fan-arjun', 2, '6-10', 8, '6-10', 10, now],
      ['seed-p7', 'usr-fan-kabir', 2, '0-5', 8, '6-10', 3, now],
      ['seed-p8', 'usr-fan-ananya', 2, '6-10', 8, '6-10', 10, now],
    ];
    for (const row of seedRows) {
      insPred.run(...row, now);
    }
  }

  _rollRealisticDelivery() {
    const r = Math.random();
    if (r < 0.06) {
      return { isWicket: true, wicketType: pick(WICKET_TYPES), runs: 0 };
    }
    if (r < 0.11) {
      return { extraType: 'wide', extraRuns: 1, runs: 0 };
    }
    if (r < 0.14) {
      return { extraType: 'noball', extraRuns: 1, runs: Math.random() < 0.45 ? 4 : Math.random() < 0.5 ? 1 : 0 };
    }
    if (r < 0.17) {
      return { extraType: Math.random() < 0.5 ? 'bye' : 'legbye', extraRuns: 1, runs: 0 };
    }
    if (r < 0.40) return { runs: 0 };
    if (r < 0.68) return { runs: 1 };
    if (r < 0.80) return { runs: 2 };
    if (r < 0.82) return { runs: 3 };
    if (r < 0.93) return { runs: 4 };
    return { runs: 6 };
  }

  _pickNextBatter(battingTeam, existingOut, striker, nonStriker) {
    const roster = TEAMS[battingTeam]?.batters || TEAMS.India.batters;
    for (const player of roster) {
      if (player !== striker && player !== nonStriker && !existingOut.has(player)) {
        return player;
      }
    }
    return roster[roster.length - 1];
  }

  _pickBowler(bowlingTeam, overNumber) {
    const bowlers = TEAMS[bowlingTeam]?.bowlers || TEAMS.Australia.bowlers;
    return bowlers[(overNumber - 1) % bowlers.length];
  }

  simulateBall(matchId = 'demo', custom = null, options = {}) {
    const matchRow = this.getMatchRow(matchId);
    if (!matchRow) return null;
    let match = mapMatchRow(matchRow);

    let cycle = match.currentCycle;
    let cycleBalls = this.getCycleBalls(matchId, cycle);
    let scorecard = computeScorecard(match, cycleBalls);

    // If match finished, seamlessly loop into a new cycle while keeping seq monotonically increasing!
    if (scorecard.status === 'completed') {
      cycle += 1;
      this.db
        .prepare('UPDATE matches SET current_cycle = ?, status = ? WHERE id = ?')
        .run(cycle, 'live', matchId);
      match.currentCycle = cycle;
      cycleBalls = [];
      scorecard = computeScorecard(match, cycleBalls);
      if (!options.silent && this.hub) {
        this.hub.broadcastEvent(matchId, {
          type: 'cycle_started',
          matchId,
          cycle,
          scorecard,
        });
      }
    }

    const innings = scorecard.currentInnings;
    const activeInn = scorecard.innings[innings];
    const battingTeam = activeInn.battingTeam;
    const bowlingTeam = activeInn.bowlingTeam;
    const outSet = new Set(activeInn.batting.filter((b) => b.isOut).map((b) => b.name));

    const over = Math.floor(activeInn.legalBalls / 6) + 1;
    const legalInCurrentOver = activeInn.legalBalls % 6;

    const battingRoster = TEAMS[battingTeam]?.batters || TEAMS.India.batters;
    const fielderRoster = TEAMS[bowlingTeam]?.batters || TEAMS.Australia.batters;

    let striker = activeInn.currentStriker || battingRoster[0];
    let nonStriker = activeInn.currentNonStriker || battingRoster[1];
    if (outSet.has(striker)) {
      striker = this._pickNextBatter(battingTeam, outSet, striker, nonStriker);
    }
    if (outSet.has(nonStriker) || nonStriker === striker) {
      nonStriker = this._pickNextBatter(battingTeam, outSet, striker, nonStriker);
    }

    const raw = custom && Object.keys(custom).length > 0 ? custom : this._rollRealisticDelivery();
    const extraType = ['wide', 'noball', 'bye', 'legbye'].includes(raw.extraType)
      ? raw.extraType
      : null;
    const extraRuns = extraType ? Math.max(1, Math.min(5, Number(raw.extraRuns ?? 1))) : 0;
    const runs =
      extraType === 'wide' || extraType === 'bye' || extraType === 'legbye'
        ? 0
        : Math.max(0, Math.min(6, Number(raw.runs ?? 0)));
    const isWicket = Boolean(raw.isWicket) && extraType !== 'wide';
    const wicketType = isWicket ? raw.wicketType || pick(WICKET_TYPES) : null;
    const batsman = raw.batsman || striker;
    const bowler = raw.bowler || this._pickBowler(bowlingTeam, over);
    const fielder =
      isWicket && (wicketType === 'caught' || wicketType === 'run out' || wicketType === 'stumped')
        ? raw.fielder || pick(fielderRoster)
        : null;
    const dismissedBatter = isWicket ? raw.dismissedBatter || batsman : null;

    const legal = isLegalDelivery(extraType);
    const totalRuns = runs + extraRuns;
    const ballInOver = legal ? legalInCurrentOver + 1 : legalInCurrentOver + 1;
    const label = formatBallBadge(runs, extraType, extraRuns, isWicket);

    // Determine next striker / non-striker after delivery
    let nextStriker = batsman;
    let nextNonStriker = nonStriker;
    if (isWicket) {
      outSet.add(dismissedBatter);
      const newcomer = this._pickNextBatter(battingTeam, outSet, striker, nonStriker);
      if (dismissedBatter === nextStriker) nextStriker = newcomer;
      else nextNonStriker = newcomer;
    }
    const swapOnRuns =
      (extraType === 'bye' || extraType === 'legbye' ? extraRuns : runs) % 2 === 1;
    if (swapOnRuns) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }
    const overCompleted = legal && legalInCurrentOver + 1 === 6;
    if (overCompleted) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }

    const now = new Date().toISOString();
    let insertedBall;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const freshMatch = this.db
        .prepare('SELECT last_seq FROM matches WHERE id = ?')
        .get(matchId);
      const nextSeq = Number(freshMatch.last_seq || 0) + 1;

      this.db
        .prepare(
          `INSERT INTO balls (
            match_id, seq, cycle, innings, over, ball_in_over, legal_ball,
            batsman, non_striker, next_striker, next_non_striker, bowler,
            runs, extra_type, extra_runs, total_runs,
            is_wicket, wicket_type, dismissed_batter, fielder, label, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          matchId,
          nextSeq,
          cycle,
          innings,
          over,
          Math.min(6, ballInOver),
          legal ? 1 : 0,
          batsman,
          nonStriker,
          nextStriker,
          nextNonStriker,
          bowler,
          runs,
          extraType,
          extraRuns,
          totalRuns,
          isWicket ? 1 : 0,
          wicketType,
          dismissedBatter,
          fielder,
          label,
          now
        );

      this.db
        .prepare('UPDATE matches SET last_seq = ? WHERE id = ?')
        .run(nextSeq, matchId);

      // Score predictions if this legal ball completed the over!
      let scoredCount = 0;
      if (overCompleted) {
        const overTotal = this.db
          .prepare(
            'SELECT COALESCE(SUM(total_runs), 0) AS total FROM balls WHERE match_id = ? AND cycle = ? AND innings = ? AND over = ?'
          )
          .get(matchId, cycle, innings, over).total;
        const pendingPreds = this.db
          .prepare(
            'SELECT id, bucket FROM predictions WHERE match_id = ? AND cycle = ? AND innings = ? AND over = ? AND scored_at IS NULL'
          )
          .all(matchId, cycle, innings, over);
        const updatePred = this.db.prepare(
          'UPDATE predictions SET actual_runs = ?, actual_bucket = ?, points = ?, scored_at = ? WHERE id = ?'
        );
        for (const p of pendingPreds) {
          const scored = scorePrediction(p.bucket, Number(overTotal));
          updatePred.run(scored.actualRuns, scored.actualBucket, scored.points, now, p.id);
          scoredCount += 1;
        }
      }

      this.db.exec('COMMIT');

      const ballRow = this.db
        .prepare('SELECT * FROM balls WHERE match_id = ? AND seq = ?')
        .get(matchId, nextSeq);
      insertedBall = mapBallRow(ballRow);
      insertedBall._overCompleted = overCompleted;
      insertedBall._scoredCount = scoredCount;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const updatedBalls = [...cycleBalls, insertedBall];
    const updatedScorecard = computeScorecard(match, updatedBalls);
    updatedScorecard.viewers = this.hub ? this.hub.getViewerCount(matchId) : 0;
    updatedScorecard.simPaused = this.paused;

    if (updatedScorecard.status === 'completed') {
      this.resetCountdown = 4; // Give fans ~10s to savor result before next loop
    }

    // Broadcast immediately — AI commentary NEVER blocks the live feed (M6a)!
    if (!options.silent && this.hub) {
      const cleanBall = { ...insertedBall };
      delete cleanBall._overCompleted;
      delete cleanBall._scoredCount;
      this.hub.broadcastBall(matchId, cleanBall, updatedScorecard);

      if (insertedBall._overCompleted) {
        this.hub.broadcastEvent(matchId, {
          type: 'leaderboard',
          matchId,
          innings,
          over,
          leaderboard: this.getLeaderboard(matchId),
        });
      }
    }

    // Kick off non-blocking AI commentary generation
    if (options.silent) {
      const text = deterministicCommentary(insertedBall, updatedScorecard);
      this.db
        .prepare(
          'UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?'
        )
        .run(text, 'deterministic-grounded', matchId, insertedBall.seq);
      insertedBall.commentary = text;
      insertedBall.commentarySource = 'deterministic-grounded';
    } else if (!options.skipAi) {
      const ballSnapshot = { ...insertedBall };
      delete ballSnapshot._overCompleted;
      delete ballSnapshot._scoredCount;
      setImmediate(async () => {
        try {
          const comm = await generateBallCommentary(ballSnapshot, updatedScorecard);
          this.db
            .prepare(
              'UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?'
            )
            .run(comm.text, comm.source, matchId, ballSnapshot.seq);
          if (!options.silent && this.hub) {
            this.hub.broadcastEvent(matchId, {
              type: 'commentary',
              matchId,
              seq: ballSnapshot.seq,
              commentary: comm.text,
              source: comm.source,
            });
          }
        } catch {
          // Commentary failure must never affect the live feed
        }
      });
    }

    // G2: Non-blocking AI innings summary with 3 highlights when an innings completes
    const justFinishedInn = updatedScorecard.innings[innings].complete;
    if (justFinishedInn || (innings === 2 && updatedScorecard.status === 'completed')) {
      const existingSummary = this.db
        .prepare(
          'SELECT id FROM innings_summaries WHERE match_id = ? AND cycle = ? AND innings = ?'
        )
        .get(matchId, cycle, innings);
      if (!existingSummary) {
        setImmediate(async () => {
          try {
            const summary = await generateInningsSummary(innings, updatedScorecard, updatedBalls);
            if (!summary) return;
            this.db
              .prepare(
                `INSERT OR IGNORE INTO innings_summaries
                  (match_id, cycle, innings, summary, highlights_json, source, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`
              )
              .run(
                matchId,
                cycle,
                innings,
                summary.summary,
                JSON.stringify(summary.highlights),
                summary.source,
                new Date().toISOString()
              );
            if (!options.silent && this.hub) {
              this.hub.broadcastEvent(matchId, {
                type: 'innings_summary',
                matchId,
                cycle,
                summary,
              });
            }
          } catch {
            // Non-blocking
          }
        });
      }
    }

    const cleanOut = { ...insertedBall };
    delete cleanOut._overCompleted;
    delete cleanOut._scoredCount;
    return { ball: cleanOut, scorecard: updatedScorecard };
  }

  simulateOver(matchId = 'demo') {
    const results = [];
    for (let i = 0; i < 12; i++) {
      const res = this.simulateBall(matchId);
      if (!res) break;
      results.push(res.ball);
      if (res.ball.legalBall && res.scorecard.legalBalls % 6 === 0) break;
      if (res.scorecard.status === 'completed') break;
    }
    return {
      balls: results,
      scorecard: this.getScorecard(matchId),
    };
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.paused) return;
      if (this.resetCountdown > 0) {
        this.resetCountdown -= 1;
        return;
      }
      try {
        this.simulateBall('demo');
      } catch (err) {
        console.error('[simulator] error:', err.message);
      }
    }, config.simIntervalMs);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.hub) {
      this.hub.broadcastEvent('demo', {
        type: 'simulator_state',
        matchId: 'demo',
        paused: this.paused,
      });
    }
  }
}

module.exports = { MatchSimulator };
