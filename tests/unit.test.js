'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('../server/auth');
const {
  bucketForRuns,
  scorePrediction,
  computeScorecard,
  buildFactsSheet,
} = require('../server/cricket');
const {
  localModerationCheck,
  verifyNumbersGrounded,
  deterministicAsk,
} = require('../server/ai');
const { SlidingWindowRateLimiter } = require('../server/ratelimit');

test('auth: scrypt hashing and JWT verification', () => {
  const hash = hashPassword('Secret123!');
  assert.equal(verifyPassword('Secret123!', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  const token = signToken({ sub: 'u1', role: 'fan', email: 'a@b.com' }, 60);
  const payload = verifyToken(token);
  assert.equal(payload.sub, 'u1');
  assert.equal(payload.role, 'fan');

  // Tampered token rejected
  assert.equal(verifyToken(token + 'x'), null);
  // Expired token rejected
  const expired = signToken({ sub: 'u1' }, -5);
  assert.equal(verifyToken(expired), null);
});

test('cricket: legal balls only for overs, correct extras, run rate, and run-out credit', () => {
  const match = {
    id: 'm1',
    title: 'Test',
    venue: 'Test',
    format: 'T10',
    oversPerInnings: 2,
    teamA: 'India',
    teamAShort: 'IND',
    teamB: 'Australia',
    teamBShort: 'AUS',
    currentCycle: 1,
  };
  const balls = [
    { seq: 1, cycle: 1, innings: 1, over: 1, ballInOver: 1, batsman: 'Rohit', nonStriker: 'Virat', bowler: 'Starc', runs: 4, extraType: null, extraRuns: 0, totalRuns: 4, isWicket: false },
    { seq: 2, cycle: 1, innings: 1, over: 1, ballInOver: 2, batsman: 'Rohit', nonStriker: 'Virat', bowler: 'Starc', runs: 0, extraType: 'wide', extraRuns: 1, totalRuns: 1, isWicket: false },
    { seq: 3, cycle: 1, innings: 1, over: 1, ballInOver: 2, batsman: 'Rohit', nonStriker: 'Virat', bowler: 'Starc', runs: 1, extraType: 'noball', extraRuns: 1, totalRuns: 2, isWicket: false },
    { seq: 4, cycle: 1, innings: 1, over: 1, ballInOver: 2, batsman: 'Virat', nonStriker: 'Rohit', bowler: 'Starc', runs: 0, extraType: 'bye', extraRuns: 2, totalRuns: 2, isWicket: false },
    { seq: 5, cycle: 1, innings: 1, over: 1, ballInOver: 3, batsman: 'Virat', nonStriker: 'Rohit', bowler: 'Starc', runs: 0, extraType: null, extraRuns: 0, totalRuns: 0, isWicket: true, wicketType: 'run out', dismissedBatter: 'Virat', fielder: 'Maxwell' },
    { seq: 6, cycle: 1, innings: 1, over: 1, ballInOver: 4, batsman: 'Rohit', nonStriker: 'Surya', bowler: 'Starc', runs: 6, extraType: null, extraRuns: 0, totalRuns: 6, isWicket: false },
  ];

  const sc = computeScorecard(match, balls);
  assert.equal(sc.runs, 15);
  assert.equal(sc.wickets, 1);
  // Only 4 legal deliveries (wide & noball excluded!)
  assert.equal(sc.legalBalls, 4);
  assert.equal(sc.overs, '0.4');
  assert.equal(sc.runRate, 22.5);
  // Run out must NOT credit bowler with a wicket
  assert.equal(sc.innings[1].bowling[0].wickets, 0);
  // Byes (2) must NOT be charged to bowler runs conceded (4 + 1 wd + 2 nb + 6 = 13)
  assert.equal(sc.innings[1].bowling[0].runsConceded, 13);
  assert.equal(sc.innings[1].extras.total, 4);
  assert.equal(sc.innings[1].extras.wides, 1);
  assert.equal(sc.innings[1].extras.noballs, 1);
  assert.equal(sc.innings[1].extras.byes, 2);
});

test('predictions: exact bucket = 10, adjacent = 3, far = 0', () => {
  assert.equal(bucketForRuns(0), '0-5');
  assert.equal(bucketForRuns(5), '0-5');
  assert.equal(bucketForRuns(6), '6-10');
  assert.equal(bucketForRuns(10), '6-10');
  assert.equal(bucketForRuns(11), '11+');
  assert.equal(bucketForRuns(24), '11+');

  assert.equal(scorePrediction('0-5', 3).points, 10);
  assert.equal(scorePrediction('6-10', 3).points, 3);
  assert.equal(scorePrediction('11+', 3).points, 0);
  assert.equal(scorePrediction('6-10', 14).points, 3);
  assert.equal(scorePrediction('0-5', 14).points, 0);
  assert.equal(scorePrediction('11+', 11).points, 10);
});

test('moderation: blocks abuse and leetspeak while allowing cricket banter', () => {
  assert.equal(localModerationCheck('What a brilliant yorker from Bumrah!').allowed, true);
  assert.equal(localModerationCheck('Bad fielding there, should have caught that').allowed, true);
  assert.equal(localModerationCheck('you are an idiot and a loser').allowed, false);
  assert.equal(localModerationCheck('you f@cking team').allowed, false);
  assert.equal(localModerationCheck('you stupid bastard').allowed, false);
  assert.equal(localModerationCheck('i will kill you').allowed, false);
});

test('AI grounding: verifies numbers and refuses unanswerable questions', () => {
  const facts = buildFactsSheet(
    {
      matchId: 'demo',
      title: 'IND vs AUS',
      venue: 'Wankhede',
      format: 'T10',
      oversPerInnings: 10,
      status: 'live',
      result: null,
      currentInnings: 1,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      runs: 22,
      wickets: 1,
      overs: '2.0',
      runRate: 11.0,
      target: null,
      runsNeeded: null,
      ballsRemaining: null,
      requiredRunRate: null,
      totalBallsRecorded: 12,
      overallTopScorer: {
        name: 'Rohit Sharma',
        team: 'India',
        runs: 15,
        balls: 7,
        fours: 2,
        sixes: 1,
        strikeRate: 214.29,
        isOut: false,
        dismissal: 'not out',
      },
      overallTopBowler: {
        name: 'Mitchell Starc',
        team: 'Australia',
        wickets: 1,
        runsConceded: 14,
        overs: '1.0',
        economy: 14.0,
      },
      innings: {
        1: {
          battingTeam: 'India',
          bowlingTeam: 'Australia',
          runs: 22,
          wickets: 1,
          overs: '2.0',
          runRate: 11.0,
          extras: { total: 1, wides: 1, noballs: 0, byes: 0, legbyes: 0 },
          totalFours: 2,
          totalSixes: 1,
          batting: [{ name: 'Rohit Sharma', runs: 15, balls: 7, fours: 2, sixes: 1, strikeRate: 214.29, isOut: false, dismissal: 'not out' }],
          bowling: [{ name: 'Mitchell Starc', wickets: 1, runsConceded: 14, overs: '1.0', legalBalls: 6, economy: 14.0, dots: 2, maidens: 0 }],
          fallOfWickets: [],
          oversSummary: [],
          partnership: { runs: 8, balls: 5 },
          currentStriker: 'Rohit Sharma',
          currentBowler: 'Mitchell Starc',
        },
        2: {
          battingTeam: 'Australia',
          bowlingTeam: 'India',
          runs: 0,
          wickets: 0,
          overs: '0.0',
          runRate: 0,
          extras: { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0 },
          totalFours: 0,
          totalSixes: 0,
          batting: [],
          bowling: [],
          fallOfWickets: [],
          oversSummary: [],
        },
      },
    },
    []
  );

  assert.equal(verifyNumbersGrounded('Rohit Sharma has 15 runs off 7 balls.', facts).ok, true);
  assert.equal(verifyNumbersGrounded('Rohit Sharma has 48 runs off 19 balls.', facts).ok, false);

  const ans = deterministicAsk('Who is the top scorer?', facts);
  assert.equal(ans.refused, false);
  assert.match(ans.answer, /Rohit Sharma/);
  assert.match(ans.answer, /15/);

  const weather = deterministicAsk('What is the weather tomorrow in Mumbai?', facts);
  assert.equal(weather.refused, true);
});

test('rate limiter: allows 5 messages per 10 seconds and blocks 6th', () => {
  const rl = new SlidingWindowRateLimiter(5, 10000);
  const t0 = 100000;
  for (let i = 0; i < 5; i++) {
    assert.equal(rl.check('u1', t0 + i * 100).allowed, true);
  }
  const sixth = rl.check('u1', t0 + 600);
  assert.equal(sixth.allowed, false);
  assert.ok(sixth.retryAfterSeconds >= 1);

  // After window expires, allowed again
  assert.equal(rl.check('u1', t0 + 10500).allowed, true);
});
