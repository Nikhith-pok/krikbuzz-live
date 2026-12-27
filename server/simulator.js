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
const {
  MATCH_FIXTURES,
  getTeamByNameOrCode,
  getMatchMetadata,
} = require('./teams');

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught', 'caught', 'run out'];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

class MatchSimulator {
  constructor({ db, hub }) {
    this.db = db;
    this.hub = hub;
    this.timer = null;
    this.bgTimer = null;
    this.bgCursor = 0;
    this.pausedMap = new Map();
    this.resetCountdownMap = new Map();
    this.ensureAllMatchesBootstrapped();
  }

  getMatchRow(matchId) {
    return this.db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  }

  getAllMatchIds() {
    return this.db
      .prepare('SELECT id FROM matches ORDER BY created_at ASC')
      .all()
      .map((r) => r.id);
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
    sc.simPaused = Boolean(this.pausedMap.get(matchId));
    sc.meta = getMatchMetadata(matchId);
    return sc;
  }

  getRecentResults(limit = 15) {
    return this.db
      .prepare(
        `SELECT match_id, cycle, title, team_a, team_a_short, team_b, team_b_short,
                score_a, score_b, result, format, finished_at
         FROM match_results
         ORDER BY finished_at DESC
         LIMIT ?`
      )
      .all(limit)
      .map((r) => ({
        matchId: r.match_id,
        cycle: r.cycle,
        title: r.title,
        teamA: r.team_a,
        teamAShort: r.team_a_short,
        teamB: r.team_b,
        teamBShort: r.team_b_short,
        teamAFlag: getTeamByNameOrCode(r.team_a_short).flag,
        teamBFlag: getTeamByNameOrCode(r.team_b_short).flag,
        scoreA: r.score_a,
        scoreB: r.score_b,
        result: r.result,
        format: r.format,
        finishedAt: r.finished_at,
      }));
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

  ensureAllMatchesBootstrapped() {
    const now = new Date().toISOString();

    for (const fx of MATCH_FIXTURES) {
      const match = this.getMatchRow(fx.id);
      if (!match || match.last_seq > 0) continue;

      if (fx.id === 'demo') {
        // Keep demo's deterministic scripted 2-over start so contract tests stay 100% consistent
        const scripted = [
          { runs: 1 }, { runs: 4 }, { runs: 0 }, { runs: 6 },
          { extraType: 'wide', extraRuns: 1 }, { runs: 2 }, { runs: 0 },
          // Over 2
          { runs: 4 }, { runs: 1 }, { isWicket: true, wicketType: 'caught' },
          { runs: 0 }, { runs: 2 }, { runs: 1 },
        ];
        for (const delivery of scripted) {
          this.simulateBall('demo', delivery, { silent: true, skipAi: false });
        }

        const insPred = this.db.prepare(
          `INSERT OR IGNORE INTO predictions
            (id, match_id, cycle, user_id, innings, over, bucket, actual_runs, actual_bucket, points, scored_at, created_at)
           VALUES (?, 'demo', 1, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
        );
        const seedRows = [
          ['seed-p1', 'usr-fan-priya', 1, '11+', 14, '11+', 10, now],
          ['seed-p2', 'usr-fan-arjun', 1, '6-10', 14, '11+', 3, now],
          ['seed-p3', 'usr-fan-kabir', 1, '11+', 14, '11+', 10, now],
          ['seed-p4', 'usr-fan-ananya', 1, '0-5', 14, '11+', 0, now],
          ['seed-p5', 'usr-fan-priya', 2, '6-10', 8, '6-10', 10, now],
          ['seed-p6', 'usr-fan-arjun', 2, '6-10', 8, '6-10', 10, now],
          ['seed-p7', 'usr-fan-kabir', 2, '0-5', 8, '6-10', 3, now],
          ['seed-p8', 'usr-fan-ananya', 2, '6-10', 8, '6-10', 10, now],
        ];
        for (const row of seedRows) insPred.run(...row, now);
      } else {
        // Pre-seed other live matches with varied realistic overs so the lobby looks vibrant immediately!
        const legalTarget = (fx.preSeedOvers || 2) * 6;
        let count = 0;
        while (count < legalTarget + 10) {
          const out = this.simulateBall(fx.id, null, { silent: true, skipAi: false });
          if (!out) break;
          if (out.scorecard.innings[1].legalBalls >= legalTarget) break;
          count += 1;
        }
        // Seed a couple of leaderboard entries per match
        const insPred = this.db.prepare(
          `INSERT OR IGNORE INTO predictions
            (id, match_id, cycle, user_id, innings, over, bucket, actual_runs, actual_bucket, points, scored_at, created_at)
           VALUES (?, ?, 1, ?, 1, 1, ?, ?, ?, ?, ?, ?)`
        );
        const ov1 = this.getScorecard(fx.id)?.innings?.[1]?.oversSummary?.[0];
        if (ov1) {
          const bkt = ov1.runs <= 5 ? '0-5' : ov1.runs <= 10 ? '6-10' : '11+';
          insPred.run(`seed-${fx.id}-p1`, fx.id, 'usr-fan-priya', bkt, ov1.runs, bkt, 10, now, now);
          insPred.run(`seed-${fx.id}-p2`, fx.id, 'usr-fan-arjun', '6-10', ov1.runs, bkt, bkt === '6-10' ? 10 : 3, now, now);
        }
      }
    }
  }

  _rollRealisticDelivery() {
    const r = Math.random();
    if (r < 0.058) {
      return { isWicket: true, wicketType: pick(WICKET_TYPES), runs: 0 };
    }
    if (r < 0.105) {
      return { extraType: 'wide', extraRuns: 1, runs: 0 };
    }
    if (r < 0.132) {
      return {
        extraType: 'noball',
        extraRuns: 1,
        runs: Math.random() < 0.45 ? 4 : Math.random() < 0.5 ? 1 : 0,
      };
    }
    if (r < 0.16) {
      return { extraType: Math.random() < 0.5 ? 'bye' : 'legbye', extraRuns: 1, runs: 0 };
    }
    if (r < 0.39) return { runs: 0 };
    if (r < 0.67) return { runs: 1 };
    if (r < 0.79) return { runs: 2 };
    if (r < 0.81) return { runs: 3 };
    if (r < 0.925) return { runs: 4 };
    return { runs: 6 };
  }

  _pickNextBatter(battingTeam, existingOut, striker, nonStriker) {
    const squad = getTeamByNameOrCode(battingTeam);
    const roster = squad.batters;
    for (const player of roster) {
      if (player !== striker && player !== nonStriker && !existingOut.has(player)) {
        return player;
      }
    }
    return roster[roster.length - 1];
  }

  _pickBowler(bowlingTeam, overNumber) {
    const squad = getTeamByNameOrCode(bowlingTeam);
    const bowlers = squad.bowlers;
    return bowlers[(overNumber - 1) % bowlers.length];
  }

  simulateBall(matchId = 'demo', custom = null, options = {}) {
    const matchRow = this.getMatchRow(matchId);
    if (!matchRow) return null;
    const match = mapMatchRow(matchRow);

    let cycle = match.currentCycle;
    let cycleBalls = this.getCycleBalls(matchId, cycle);
    let scorecard = computeScorecard(match, cycleBalls);

    // Loop seamlessly into a new cycle while keeping seq monotonically increasing forever!
    if (scorecard.status === 'completed') {
      cycle += 1;
      this.db
        .prepare('UPDATE matches SET current_cycle = ?, status = ? WHERE id = ?')
        .run(cycle, 'live', matchId);
      match.currentCycle = cycle;
      cycleBalls = [];
      scorecard = computeScorecard(match, cycleBalls);
      if (!options.silent && this.hub) {
        scorecard.meta = getMatchMetadata(matchId);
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

    const battingRoster = getTeamByNameOrCode(battingTeam).batters;
    const fielderRoster = getTeamByNameOrCode(bowlingTeam).batters;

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
    const ballInOver = legalInCurrentOver + 1;
    const label = formatBallBadge(runs, extraType, extraRuns, isWicket);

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
          matchId, nextSeq, cycle, innings, over, Math.min(6, ballInOver),
          legal ? 1 : 0, batsman, nonStriker, nextStriker, nextNonStriker,
          bowler, runs, extraType, extraRuns, totalRuns,
          isWicket ? 1 : 0, wicketType, dismissedBatter, fielder, label, now
        );

      this.db.prepare('UPDATE matches SET last_seq = ? WHERE id = ?').run(nextSeq, matchId);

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
        }
      }

      this.db.exec('COMMIT');

      const ballRow = this.db
        .prepare('SELECT * FROM balls WHERE match_id = ? AND seq = ?')
        .get(matchId, nextSeq);
      insertedBall = mapBallRow(ballRow);
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const updatedBalls = [...cycleBalls, insertedBall];
    const updatedScorecard = computeScorecard(match, updatedBalls);
    updatedScorecard.viewers = this.hub ? this.hub.getViewerCount(matchId) : 0;
    updatedScorecard.simPaused = Boolean(this.pausedMap.get(matchId));
    updatedScorecard.meta = getMatchMetadata(matchId);

    if (updatedScorecard.status === 'completed') {
      this.resetCountdownMap.set(matchId, 4);
      // Archive result into match_results
      try {
        const i1 = updatedScorecard.innings[1];
        const i2 = updatedScorecard.innings[2];
        this.db
          .prepare(
            `INSERT OR IGNORE INTO match_results
              (match_id, cycle, title, team_a, team_a_short, team_b, team_b_short, score_a, score_b, result, format, finished_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            matchId,
            cycle,
            match.title,
            match.teamA,
            match.teamAShort,
            match.teamB,
            match.teamBShort,
            `${i1.runs}/${i1.wickets} (${i1.overs})`,
            `${i2.runs}/${i2.wickets} (${i2.overs})`,
            updatedScorecard.result || 'Match completed',
            match.format,
            now
          );
      } catch {
        // non-fatal
      }
    }

    if (!options.silent && this.hub) {
      this.hub.broadcastBall(matchId, insertedBall, updatedScorecard);
      if (overCompleted) {
        this.hub.broadcastEvent(matchId, {
          type: 'leaderboard',
          matchId,
          innings,
          over,
          leaderboard: this.getLeaderboard(matchId),
        });
      }
    }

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
      setImmediate(async () => {
        try {
          const comm = await generateBallCommentary(ballSnapshot, updatedScorecard);
          this.db
            .prepare(
              'UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?'
            )
            .run(comm.text, comm.source, matchId, ballSnapshot.seq);
          if (this.hub) {
            this.hub.broadcastEvent(matchId, {
              type: 'commentary',
              matchId,
              seq: ballSnapshot.seq,
              commentary: comm.text,
              source: comm.source,
            });
          }
        } catch {
          // Non-blocking
        }
      });
    }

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
                matchId, cycle, innings, summary.summary,
                JSON.stringify(summary.highlights), summary.source, new Date().toISOString()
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

    return { ball: insertedBall, scorecard: updatedScorecard };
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

  _tickMatch(matchId) {
    if (this.pausedMap.get(matchId)) return;
    const cd = this.resetCountdownMap.get(matchId) || 0;
    if (cd > 0) {
      this.resetCountdownMap.set(matchId, cd - 1);
      return;
    }
    try {
      this.simulateBall(matchId);
    } catch (err) {
      console.error(`[simulator:${matchId}] error:`, err.message);
    }
  }

  start() {
    if (this.timer) return;
    // Always tick `demo` on the fast primary heartbeat (>= 1 ball / 2.5s)
    this.timer = setInterval(() => this._tickMatch('demo'), config.simIntervalMs);
    if (this.timer.unref) this.timer.unref();

    // Rotate through all other live matches smoothly so every card ticks live!
    const otherMatches = this.getAllMatchIds().filter((id) => id !== 'demo');
    if (otherMatches.length > 0) {
      this.bgTimer = setInterval(() => {
        // Tick 2 background matches every 1.6s so every match updates regularly
        for (let k = 0; k < 2; k++) {
          const id = otherMatches[this.bgCursor % otherMatches.length];
          this.bgCursor += 1;
          this._tickMatch(id);
        }
      }, 1600);
      if (this.bgTimer.unref) this.bgTimer.unref();
    }
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.bgTimer) {
      clearInterval(this.bgTimer);
      this.bgTimer = null;
    }
  }

  setPaused(paused, matchId = 'demo') {
    this.pausedMap.set(matchId, Boolean(paused));
    if (this.hub) {
      this.hub.broadcastEvent(matchId, {
        type: 'simulator_state',
        matchId,
        paused: Boolean(paused),
      });
    }
  }
}

module.exports = { MatchSimulator };
