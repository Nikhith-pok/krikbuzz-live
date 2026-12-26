'use strict';

const assert = require('node:assert/strict');
const { createApp } = require('../server/index');
const config = require('../server/config');

async function req(baseUrl, path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function run() {
  const app = createApp({ dbPath: ':memory:', autoSimulate: false });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  let passed = 0;
  const check = (name, fn) => {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  };

  try {
    console.log('\nRunning Krikbuzz Live contract tests...');

    // 1. Health
    const health = await req(baseUrl, '/api/health');
    check('GET /api/health returns {status:"ok"}', () => {
      assert.equal(health.status, 200);
      assert.equal(health.data.status, 'ok');
    });

    // 2. Auth signup (cannot self-elevate to admin!) + duplicate 409
    const signup = await req(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: { email: 'fan1@test.com', password: 'Password1!', name: 'Test Fan', role: 'admin' },
    });
    check('POST /api/auth/signup returns token and forces role=fan', () => {
      assert.equal(signup.status, 201);
      assert.ok(signup.data.token);
      assert.equal(signup.data.user.role, 'fan');
    });
    const fanToken = signup.data.token;

    const dupSignup = await req(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: { email: 'fan1@test.com', password: 'Password1!', name: 'Dup' },
    });
    check('Duplicate signup returns 409', () => assert.equal(dupSignup.status, 409));

    // 3. Auth login (fan bad pass 401, fan ok 200, admin ok 200)
    const badLogin = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'fan1@test.com', password: 'wrong' },
    });
    check('Bad login returns 401', () => assert.equal(badLogin.status, 401));

    const adminLogin = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: config.adminEmail, password: config.adminPassword },
    });
    check('Admin login succeeds with role=admin', () => {
      assert.equal(adminLogin.status, 200);
      assert.equal(adminLogin.data.user.role, 'admin');
    });
    const adminToken = adminLogin.data.token;

    // 4. Matches & balls replay
    const matches = await req(baseUrl, '/api/matches');
    check('GET /api/matches includes demo match', () => {
      assert.equal(matches.status, 200);
      assert.ok(matches.data.matches.some((m) => m.id === 'demo'));
    });

    const allBalls = await req(baseUrl, '/api/matches/demo/balls?since=0');
    check('GET /api/matches/demo/balls?since=0 returns sequenced balls', () => {
      assert.equal(allBalls.status, 200);
      assert.ok(allBalls.data.balls.length >= 12);
      for (let i = 1; i < allBalls.data.balls.length; i++) {
        assert.ok(allBalls.data.balls[i].seq > allBalls.data.balls[i - 1].seq);
      }
    });

    const lastBefore = allBalls.data.balls[allBalls.data.balls.length - 1].seq;
    const sinceBalls = await req(baseUrl, `/api/matches/demo/balls?since=${lastBefore - 3}`);
    check('GET /api/matches/demo/balls?since=<seq> returns strictly balls after seq', () => {
      assert.equal(sinceBalls.data.balls.length, 3);
      assert.equal(sinceBalls.data.balls[0].seq, lastBefore - 2);
    });

    // 5. Simulate admin-only enforcement
    const simNoAuth = await req(baseUrl, '/api/matches/demo/simulate', { method: 'POST', body: {} });
    check('POST /api/matches/demo/simulate without auth returns 401', () => assert.equal(simNoAuth.status, 401));

    const simFan = await req(baseUrl, '/api/matches/demo/simulate', { method: 'POST', body: {}, token: fanToken });
    check('POST /api/matches/demo/simulate as fan returns 403', () => assert.equal(simFan.status, 403));

    // 6. Predictions: invalid bucket 400, locked over 409, valid future over 201, double prediction 409, scoring!
    const badBucket = await req(baseUrl, '/api/matches/demo/predictions', {
      method: 'POST',
      body: { innings: 1, over: 5, bucket: '99+' },
      token: fanToken,
    });
    check('Invalid prediction bucket returns 400', () => assert.equal(badBucket.status, 400));

    const lockedPred = await req(baseUrl, '/api/matches/demo/predictions', {
      method: 'POST',
      body: { innings: 1, over: 1, bucket: '6-10' },
      token: fanToken,
    });
    check('Prediction for already started over returns 409', () => assert.equal(lockedPred.status, 409));

    const okPred = await req(baseUrl, '/api/matches/demo/predictions', {
      method: 'POST',
      body: { innings: 1, over: 3, bucket: '11+' },
      token: fanToken,
    });
    check('Prediction for future over 3 returns 201', () => assert.equal(okPred.status, 201));

    const doublePred = await req(baseUrl, '/api/matches/demo/predictions', {
      method: 'POST',
      body: { innings: 1, over: 3, bucket: '0-5' },
      token: fanToken,
    });
    check('Double prediction for same over returns 409', () => assert.equal(doublePred.status, 409));

    // Simulate 6 legal balls of Over 3 (2 runs each = 12 runs -> bucket '11+' -> 10 pts!)
    for (let i = 0; i < 6; i++) {
      const sim = await req(baseUrl, '/api/matches/demo/simulate', {
        method: 'POST',
        body: { runs: 2 },
        token: adminToken,
      });
      assert.equal(sim.status, 201);
    }

    const lb = await req(baseUrl, '/api/matches/demo/leaderboard');
    check('Over 3 prediction auto-scored (10 pts) and visible on leaderboard', () => {
      assert.equal(lb.status, 200);
      const me = lb.data.leaderboard.find((r) => r.name === 'Test Fan');
      assert.ok(me, 'Test Fan missing from leaderboard');
      assert.equal(me.points, 10);
      assert.equal(me.correct, 1);
    });

    // 7. Chat: AI moderation (422) + rate limit (5/10s -> 6th returns 429)
    const abuse = await req(baseUrl, '/api/matches/demo/chat', {
      method: 'POST',
      body: { text: 'you are a stupid idiot bastard' },
      token: fanToken,
    });
    check('Abusive chat message blocked with HTTP 422', () => {
      assert.equal(abuse.status, 422);
      assert.equal(abuse.data.moderated, true);
    });

    // Note: rate limiter counts check calls before moderation, so test with fresh user for clean 5/10s count
    const fan2 = await req(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: { email: 'fan2@test.com', password: 'Password1!', name: 'Rate Fan' },
    });
    for (let i = 1; i <= 5; i++) {
      const ok = await req(baseUrl, '/api/matches/demo/chat', {
        method: 'POST',
        body: { text: `Go India! cheer #${i}` },
        token: fan2.data.token,
      });
      assert.equal(ok.status, 201);
    }
    const sixth = await req(baseUrl, '/api/matches/demo/chat', {
      method: 'POST',
      body: { text: 'One too many!' },
      token: fan2.data.token,
    });
    check('6th chat message within 10s returns HTTP 429', () => assert.equal(sixth.status, 429));

    // 8. Ask the match: grounded answer + refusal
    const askTop = await req(baseUrl, '/api/matches/demo/ask', {
      method: 'POST',
      body: { question: 'Who is the top scorer?' },
    });
    check('Ask the match returns grounded top scorer', () => {
      assert.equal(askTop.status, 200);
      assert.equal(typeof askTop.data.answer, 'string');
      assert.equal(askTop.data.refused, false);
    });

    const askWeather = await req(baseUrl, '/api/matches/demo/ask', {
      method: 'POST',
      body: { question: 'What is the weather tomorrow?' },
    });
    check('Ask the match refuses unanswerable question', () => {
      assert.equal(askWeather.status, 200);
      assert.equal(askWeather.data.refused, true);
    });

    console.log(`\nAll ${passed} contract assertions passed!\n`);
  } finally {
    await app.close();
  }
}

run().catch((err) => {
  console.error('\nCONTRACT TEST FAILED:', err);
  process.exit(1);
});
