'use strict';

const BUCKETS = ['0-5', '6-10', '11+'];

function bucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

function isValidBucket(bucket) {
  return BUCKETS.includes(bucket);
}

/**
 * Scores a prediction against actual runs in that over.
 * Exact bucket = 10 pts, adjacent bucket = 3 pts, otherwise 0.
 */
function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = bucketForRuns(actualRuns);
  const pIdx = BUCKETS.indexOf(predictedBucket);
  const aIdx = BUCKETS.indexOf(actualBucket);
  let points = 0;
  if (pIdx !== -1 && aIdx !== -1) {
    const diff = Math.abs(pIdx - aIdx);
    if (diff === 0) points = 10;
    else if (diff === 1) points = 3;
  }
  return { points, actualRuns, actualBucket };
}

function isLegalDelivery(extraType) {
  return extraType !== 'wide' && extraType !== 'noball';
}

function formatOvers(legalBalls) {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function runRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return round2((runs / legalBalls) * 6);
}

function buildInningsSummary(balls, battingTeam, bowlingTeam, oversPerInnings) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0 };
  const battersMap = new Map();
  const bowlersMap = new Map();
  const oversMap = new Map();
  const fallOfWickets = [];

  let currentPartnershipRuns = 0;
  let currentPartnershipBalls = 0;

  function ensureBatter(name) {
    if (!battersMap.has(name)) {
      battersMap.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: 'not out',
      });
    }
    return battersMap.get(name);
  }

  function ensureBowler(name) {
    if (!bowlersMap.has(name)) {
      bowlersMap.set(name, {
        name,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        dots: 0,
        maidens: 0,
        economy: 0,
        wides: 0,
        noballs: 0,
      });
    }
    return bowlersMap.get(name);
  }

  function ensureOver(overNum) {
    if (!oversMap.has(overNum)) {
      oversMap.set(overNum, {
        over: overNum,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        bowler: '',
        balls: [],
        bowlerRunsOnly: 0,
        complete: false,
        bucket: null,
      });
    }
    return oversMap.get(overNum);
  }

  let lastStriker = null;
  let lastNonStriker = null;
  let lastBowler = null;

  for (const ball of balls) {
    const batRuns = Number(ball.runs || 0);
    const extraRuns = Number(ball.extraRuns || 0);
    const extraType = ball.extraType || null;
    const totalRuns = Number(ball.totalRuns ?? batRuns + extraRuns);
    const legal = isLegalDelivery(extraType);
    const isWicket = Boolean(ball.isWicket);
    const wicketType = ball.wicketType || null;
    const dismissedBatter = ball.dismissedBatter || ball.batsman;
    const overNum = Number(ball.over);

    runs += totalRuns;
    if (legal) legalBalls += 1;

    currentPartnershipRuns += totalRuns;
    if (legal) currentPartnershipBalls += 1;

    if (extraRuns > 0 || extraType) {
      extras.total += extraRuns;
      if (extraType === 'wide') extras.wides += extraRuns;
      else if (extraType === 'noball') extras.noballs += extraRuns;
      else if (extraType === 'bye') extras.byes += extraRuns;
      else if (extraType === 'legbye') extras.legbyes += extraRuns;
    }

    const batter = ensureBatter(ball.batsman);
    if (ball.nonStriker) ensureBatter(ball.nonStriker);
    if (extraType !== 'wide') {
      batter.balls += 1;
    }
    if (extraType !== 'bye' && extraType !== 'legbye') {
      batter.runs += batRuns;
      if (batRuns === 4) batter.fours += 1;
      if (batRuns === 6) batter.sixes += 1;
    }

    const bowler = ensureBowler(ball.bowler);
    if (legal) bowler.legalBalls += 1;
    if (extraType === 'wide') {
      bowler.wides += 1;
      bowler.runsConceded += extraRuns;
    } else if (extraType === 'noball') {
      bowler.noballs += 1;
      bowler.runsConceded += extraRuns + batRuns;
    } else if (extraType === 'bye' || extraType === 'legbye') {
      // Byes / legbyes are not charged to the bowler
    } else {
      bowler.runsConceded += batRuns;
      if (batRuns === 0 && !isWicket) bowler.dots += 1;
    }

    const ov = ensureOver(overNum);
    ov.runs += totalRuns;
    ov.bowler = ball.bowler;
    if (legal) ov.legalBalls += 1;
    if (extraType !== 'bye' && extraType !== 'legbye') {
      ov.bowlerRunsOnly += totalRuns;
    }
    if (isWicket) ov.wickets += 1;
    ov.balls.push(
      ball.label || formatBallBadge(batRuns, extraType, extraRuns, isWicket)
    );
    if (ov.legalBalls >= 6) {
      ov.complete = true;
      ov.bucket = bucketForRuns(ov.runs);
    }

    if (isWicket) {
      wickets += 1;
      const outB = ensureBatter(dismissedBatter);
      outB.isOut = true;
      outB.dismissal = formatDismissal(wicketType, ball.bowler, ball.fielder);
      if (wicketType !== 'run out') {
        bowler.wickets += 1;
      }
      fallOfWickets.push({
        wicket: wickets,
        batter: dismissedBatter,
        runs,
        over: `${overNum - 1}.${Math.min(6, ov.legalBalls)}`.replace('.6', ''),
        overFormatted: formatOvers(legalBalls),
        dismissal: outB.dismissal,
      });
      currentPartnershipRuns = 0;
      currentPartnershipBalls = 0;
    }

    lastStriker = ball.nextStriker || ball.batsman;
    lastNonStriker = ball.nextNonStriker || ball.nonStriker || null;
    lastBowler = ball.bowler;
  }

  // Compute strike rates & economy rates
  const batting = [...battersMap.values()].map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? round2((b.runs / b.balls) * 100) : 0,
  }));

  // Compute maidens from completed overs
  for (const ov of oversMap.values()) {
    if (ov.complete && ov.bowlerRunsOnly === 0 && ov.bowler && bowlersMap.has(ov.bowler)) {
      bowlersMap.get(ov.bowler).maidens += 1;
    }
  }

  const bowling = [...bowlersMap.values()].map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: bw.legalBalls > 0 ? round2((bw.runsConceded / bw.legalBalls) * 6) : 0,
  }));

  const overs = [...oversMap.values()]
    .sort((a, b) => a.over - b.over)
    .map(({ bowlerRunsOnly, ...rest }) => rest);

  const highestStartedOver =
    overs.length > 0 ? Math.max(...overs.map((o) => o.over)) : 0;
  const maxLegalBalls = oversPerInnings * 6;
  const complete = wickets >= 10 || legalBalls >= maxLegalBalls;

  const topScorer =
    [...batting].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const topBowler =
    [...bowling].sort(
      (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
    )[0] || null;

  const lastOver = overs.length > 0 ? overs[overs.length - 1] : null;
  const totalFours = batting.reduce((s, b) => s + b.fours, 0);
  const totalSixes = batting.reduce((s, b) => s + b.sixes, 0);

  let cumulativeRuns = 0;
  const worm = overs.map((o) => {
    cumulativeRuns += o.runs;
    return { over: o.over, runs: cumulativeRuns, wickets: o.wickets };
  });

  return {
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    oversDecimal: round2(legalBalls / 6),
    runRate: runRate(runs, legalBalls),
    extras,
    totalFours,
    totalSixes,
    batting,
    bowling,
    oversSummary: overs,
    worm,
    fallOfWickets,
    partnership: {
      runs: currentPartnershipRuns,
      balls: currentPartnershipBalls,
    },
    currentStriker: lastStriker,
    currentNonStriker: lastNonStriker,
    currentBowler: lastBowler,
    highestStartedOver,
    lastOver,
    complete,
    topScorer,
    topBowler,
  };
}

/**
 * Estimates live win probability (0-100%) for Team A and Team B from match state.
 */
function computeWinProbability(status, currentInnings, inn1, inn2, target, ballsRemaining, oversPerInnings) {
  if (status === 'completed') {
    if (inn2.runs >= target) return { teamA: 0, teamB: 100 };
    if (inn2.runs === inn1.runs) return { teamA: 50, teamB: 50 };
    return { teamA: 100, teamB: 0 };
  }
  if (currentInnings === 1) {
    const parRate = 9.0;
    const progress = Math.max(0.08, inn1.legalBalls / (oversPerInnings * 6));
    const rateEdge = (inn1.runRate - parRate) * 2.2 * Math.min(1, progress * 1.6);
    const wicketPenalty = inn1.wickets * 5.2;
    const rawA = Math.round(52 + rateEdge - wicketPenalty);
    const teamA = Math.max(15, Math.min(88, rawA));
    return { teamA, teamB: 100 - teamA };
  }
  // Innings 2 chase
  const needed = Math.max(0, target - inn2.runs);
  const bRem = Math.max(1, ballsRemaining ?? oversPerInnings * 6);
  const rrr = (needed / bRem) * 6;
  const wktsLeft = Math.max(0, 10 - inn2.wickets);
  const pressure = (rrr - 9.2) * 5.5 - (wktsLeft - 6) * 6.5;
  const rawB = Math.round(50 - pressure);
  const teamB = Math.max(4, Math.min(96, rawB));
  return { teamA: 100 - teamB, teamB };
}

function formatBallBadge(runs, extraType, extraRuns, isWicket) {
  if (isWicket && extraType === 'noball') return 'W+NB';
  if (isWicket) return 'W';
  if (extraType === 'wide') return extraRuns > 1 ? `${extraRuns}WD` : 'WD';
  if (extraType === 'noball') return runs > 0 ? `${runs + extraRuns}NB` : 'NB';
  if (extraType === 'bye') return `${extraRuns}B`;
  if (extraType === 'legbye') return `${extraRuns}LB`;
  return String(runs);
}

function formatDismissal(wicketType, bowler, fielder) {
  const t = wicketType || 'bowled';
  if (t === 'caught') return fielder ? `c ${fielder} b ${bowler}` : `c & b ${bowler}`;
  if (t === 'lbw') return `lbw b ${bowler}`;
  if (t === 'stumped') return fielder ? `st ${fielder} b ${bowler}` : `st b ${bowler}`;
  if (t === 'run out') return fielder ? `run out (${fielder})` : 'run out';
  return `b ${bowler}`;
}

/**
 * Computes full live match scorecard and state from persisted balls of the current cycle.
 */
function computeScorecard(match, allCycleBalls) {
  const oversPerInnings = Number(match.oversPerInnings || 10);
  const inn1Balls = allCycleBalls.filter((b) => Number(b.innings) === 1);
  const inn2Balls = allCycleBalls.filter((b) => Number(b.innings) === 2);

  const inn1 = buildInningsSummary(inn1Balls, match.teamA, match.teamB, oversPerInnings);
  const target = inn1.complete || inn2Balls.length > 0 ? inn1.runs + 1 : null;
  const inn2 = buildInningsSummary(inn2Balls, match.teamB, match.teamA, oversPerInnings);

  let currentInnings = 1;
  if (inn1.complete || inn2Balls.length > 0) {
    currentInnings = 2;
  }

  let status = 'live';
  let result = null;
  let requiredRunRate = null;
  let runsNeeded = null;
  let ballsRemaining = null;

  if (currentInnings === 2 && target !== null) {
    runsNeeded = Math.max(0, target - inn2.runs);
    ballsRemaining = Math.max(0, oversPerInnings * 6 - inn2.legalBalls);
    if (inn2.runs >= target) {
      status = 'completed';
      const wicketsLeft = Math.max(0, 10 - inn2.wickets);
      result = `${match.teamB} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
    } else if (inn2.complete) {
      status = 'completed';
      if (inn2.runs === inn1.runs) {
        result = 'Match tied!';
      } else {
        const margin = inn1.runs - inn2.runs;
        result = `${match.teamA} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
    } else {
      requiredRunRate = ballsRemaining > 0 ? round2((runsNeeded / ballsRemaining) * 6) : 0;
    }
  }

  const active = currentInnings === 1 ? inn1 : inn2;
  const lastSeq =
    allCycleBalls.length > 0 ? allCycleBalls[allCycleBalls.length - 1].seq : 0;

  // Next open over for prediction
  // If active innings hasn't bowled a ball in over N, over N is open.
  // Once ball 1 of over N is bowled, over N is locked and N+1 is open (if <= oversPerInnings).
  const activeOverInProgress =
    active.oversSummary.length > 0 && !active.oversSummary[active.oversSummary.length - 1].complete
      ? active.oversSummary[active.oversSummary.length - 1].over
      : null;

  const currentStartedOver = active.highestStartedOver;
  const nextPredictOver =
    status === 'completed'
      ? null
      : currentStartedOver < oversPerInnings
        ? currentStartedOver + 1
        : currentInnings === 1
          ? 1
          : null;
  const nextPredictInnings =
    status === 'completed'
      ? null
      : currentStartedOver < oversPerInnings
        ? currentInnings
        : currentInnings === 1
          ? 2
          : null;

  // Overall top scorer and bowler across the match
  const allBatting = [
    ...inn1.batting.map((b) => ({ ...b, team: match.teamA, innings: 1 })),
    ...inn2.batting.map((b) => ({ ...b, team: match.teamB, innings: 2 })),
  ];
  const allBowling = [
    ...inn1.bowling.map((b) => ({ ...b, team: match.teamB, innings: 1 })),
    ...inn2.bowling.map((b) => ({ ...b, team: match.teamA, innings: 2 })),
  ];
  const overallTopScorer =
    [...allBatting].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const overallTopBowler =
    [...allBowling].sort(
      (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
    )[0] || null;

  const winProb = computeWinProbability(
    status,
    currentInnings,
    inn1,
    inn2,
    target,
    ballsRemaining,
    oversPerInnings
  );

  return {
    matchId: match.id,
    title: match.title,
    venue: match.venue,
    format: match.format,
    oversPerInnings,
    teamA: match.teamA,
    teamB: match.teamB,
    teamAShort: match.teamAShort,
    teamBShort: match.teamBShort,
    cycle: Number(allCycleBalls[0]?.cycle || match.currentCycle || 1),
    status,
    result,
    winProb,
    currentInnings,
    battingTeam: active.battingTeam,
    bowlingTeam: active.bowlingTeam,
    runs: active.runs,
    wickets: active.wickets,
    legalBalls: active.legalBalls,
    overs: active.overs,
    runRate: active.runRate,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    currentStartedOver,
    activeOverInProgress,
    nextPredictInnings,
    nextPredictOver,
    lastSeq,
    totalBallsRecorded: allCycleBalls.length,
    recentBalls: allCycleBalls.slice(-12).map((b) => ({
      seq: b.seq,
      innings: b.innings,
      over: b.over,
      ballInOver: b.ballInOver,
      badge: b.label || formatBallBadge(b.runs, b.extraType, b.extraRuns, b.isWicket),
      runs: b.runs,
      totalRuns: b.totalRuns,
      extraType: b.extraType,
      isWicket: Boolean(b.isWicket),
    })),
    innings: {
      1: inn1,
      2: inn2,
    },
    overallTopScorer,
    overallTopBowler,
  };
}

/**
 * Canonical ground-truth facts JSON passed to AI commentary / Q&A and numeric verifier.
 */
function buildFactsSheet(scorecard, allCycleBalls) {
  const activeInn = scorecard.innings[scorecard.currentInnings];
  const lastBalls = allCycleBalls.slice(-10).map((b) => ({
    seq: b.seq,
    innings: b.innings,
    over: b.over,
    ballInOver: b.ballInOver,
    batsman: b.batsman,
    bowler: b.bowler,
    runs: b.runs,
    extraType: b.extraType,
    extraRuns: b.extraRuns,
    totalRuns: b.totalRuns,
    isWicket: Boolean(b.isWicket),
    wicketType: b.wicketType,
    badge: b.label || formatBallBadge(b.runs, b.extraType, b.extraRuns, b.isWicket),
  }));

  return {
    matchId: scorecard.matchId,
    title: scorecard.title,
    venue: scorecard.venue,
    format: scorecard.format,
    oversPerInnings: scorecard.oversPerInnings,
    status: scorecard.status,
    result: scorecard.result,
    currentInnings: scorecard.currentInnings,
    currentScore: `${scorecard.battingTeam} ${scorecard.runs}/${scorecard.wickets} (${scorecard.overs} overs)`,
    runs: scorecard.runs,
    wickets: scorecard.wickets,
    overs: scorecard.overs,
    runRate: scorecard.runRate,
    target: scorecard.target,
    runsNeeded: scorecard.runsNeeded,
    ballsRemaining: scorecard.ballsRemaining,
    requiredRunRate: scorecard.requiredRunRate,
    totalBallsRecorded: scorecard.totalBallsRecorded,
    partnership: activeInn.partnership,
    currentStriker: activeInn.currentStriker,
    currentBowler: activeInn.currentBowler,
    overallTopScorer: scorecard.overallTopScorer,
    overallTopBowler: scorecard.overallTopBowler,
    innings1: {
      team: scorecard.innings[1].battingTeam,
      bowlingTeam: scorecard.innings[1].bowlingTeam,
      runs: scorecard.innings[1].runs,
      wickets: scorecard.innings[1].wickets,
      overs: scorecard.innings[1].overs,
      runRate: scorecard.innings[1].runRate,
      extras: scorecard.innings[1].extras,
      totalFours: scorecard.innings[1].totalFours,
      totalSixes: scorecard.innings[1].totalSixes,
      batting: scorecard.innings[1].batting,
      bowling: scorecard.innings[1].bowling,
      fallOfWickets: scorecard.innings[1].fallOfWickets,
      oversSummary: scorecard.innings[1].oversSummary.map((o) => ({
        over: o.over,
        runs: o.runs,
        wickets: o.wickets,
        bowler: o.bowler,
        bucket: o.bucket,
        complete: o.complete,
      })),
    },
    innings2: {
      team: scorecard.innings[2].battingTeam,
      bowlingTeam: scorecard.innings[2].bowlingTeam,
      runs: scorecard.innings[2].runs,
      wickets: scorecard.innings[2].wickets,
      overs: scorecard.innings[2].overs,
      runRate: scorecard.innings[2].runRate,
      extras: scorecard.innings[2].extras,
      totalFours: scorecard.innings[2].totalFours,
      totalSixes: scorecard.innings[2].totalSixes,
      batting: scorecard.innings[2].batting,
      bowling: scorecard.innings[2].bowling,
      fallOfWickets: scorecard.innings[2].fallOfWickets,
      oversSummary: scorecard.innings[2].oversSummary.map((o) => ({
        over: o.over,
        runs: o.runs,
        wickets: o.wickets,
        bowler: o.bowler,
        bucket: o.bucket,
        complete: o.complete,
      })),
    },
    lastBalls,
  };
}

module.exports = {
  BUCKETS,
  bucketForRuns,
  isValidBucket,
  scorePrediction,
  isLegalDelivery,
  formatOvers,
  round2,
  runRate,
  formatBallBadge,
  formatDismissal,
  computeScorecard,
  buildFactsSheet,
};
