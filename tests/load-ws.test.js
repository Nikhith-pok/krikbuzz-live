'use strict';

const assert = require('node:assert/strict');
const { createApp } = require('../server/index');
const config = require('../server/config');

const NUM_CLIENTS = 50;

function openWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const receivedBalls = [];
    let syncComplete = null;
    const waitReady = setTimeout(() => reject(new Error('WS sync timeout')), 8000);

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'ball') {
        receivedBalls.push({ ...msg, receivedAt: Date.now() });
      } else if (msg.type === 'sync_complete') {
        syncComplete = msg;
        clearTimeout(waitReady);
        resolve({ ws, receivedBalls, syncComplete });
      }
    });
    ws.addEventListener('error', (err) => {
      clearTimeout(waitReady);
      reject(err);
    });
  });
}

async function run() {
  const app = createApp({ dbPath: ':memory:', autoSimulate: false });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsBase = `ws://127.0.0.1:${port}/ws?matchId=demo`;

  const clients = [];
  try {
    console.log(`\nRunning 50-client WebSocket fan-out & reconnect replay test...`);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: config.adminEmail, password: config.adminPassword }),
    });
    const { token: adminToken } = await loginRes.json();

    const startSeq = app.simulator.getScorecard('demo').lastSeq;

    // 1. Connect 50 concurrent WebSocket clients starting from startSeq
    const conns = await Promise.all(
      Array.from({ length: NUM_CLIENTS }, () => openWs(`${wsBase}&since=${startSeq}`))
    );
    clients.push(...conns.map((c) => c.ws));
    console.log(`  ✓ Connected ${NUM_CLIENTS} concurrent clients`);

    // 2. Simulate 1 ball and measure fan-out latency across ALL 50 clients
    const t0 = Date.now();
    const simRes = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ runs: 4 }),
    });
    assert.equal(simRes.status, 201);
    const { ball: liveBall } = await simRes.json();

    // Wait up to 1s for all 50 clients to receive the ball
    await new Promise((resolve, reject) => {
      const deadline = setTimeout(
        () => reject(new Error('Not all 50 clients received the ball within 1s')),
        1000
      );
      const poll = setInterval(() => {
        if (conns.every((c) => c.receivedBalls.some((b) => b.seq === liveBall.seq))) {
          clearTimeout(deadline);
          clearInterval(poll);
          resolve();
        }
      }, 10);
    });

    const latencies = conns.map((c) => {
      const hit = c.receivedBalls.find((b) => b.seq === liveBall.seq);
      return hit.receivedAt - t0;
    });
    const maxLat = Math.max(...latencies);
    const avgLat = Math.round(latencies.reduce((s, n) => s + n, 0) / latencies.length);
    assert.ok(maxLat < 1000, `Expected max latency < 1000ms, got ${maxLat}ms`);
    console.log(`  ✓ All 50 clients received seq #${liveBall.seq} (avg ${avgLat}ms, max ${maxLat}ms < 1000ms)`);

    // 3. Disconnect one client, simulate 5 balls while offline, then reconnect with since=<liveBall.seq>
    conns[0].ws.close();
    const missedSeqs = [];
    for (let i = 0; i < 5; i++) {
      const r = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ runs: i === 2 ? 6 : 1 }),
      });
      const data = await r.json();
      missedSeqs.push(data.ball.seq);
    }

    const reconnected = await openWs(`${wsBase}&since=${liveBall.seq}`);
    clients.push(reconnected.ws);

    // Send 1 more live ball right after reconnect
    const liveAfterRes = await fetch(`${baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ runs: 0 }),
    });
    const { ball: liveAfterBall } = await liveAfterRes.json();

    await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('Reconnected client missed live ball')), 1000);
      const poll = setInterval(() => {
        if (reconnected.receivedBalls.some((b) => b.seq === liveAfterBall.seq)) {
          clearTimeout(deadline);
          clearInterval(poll);
          resolve();
        }
      }, 10);
    });

    const gotSeqs = reconnected.receivedBalls.map((b) => b.seq);
    const expectedSeqs = [...missedSeqs, liveAfterBall.seq];
    assert.deepEqual(gotSeqs, expectedSeqs);
    assert.equal(reconnected.receivedBalls[0].replay, true);
    assert.equal(reconnected.receivedBalls[reconnected.receivedBalls.length - 1].replay, false);
    console.log(`  ✓ Reconnect replay delivered missed [${missedSeqs.join(', ')}] in order BEFORE live #${liveAfterBall.seq} (zero dupes, zero drops)\n`);
  } finally {
    for (const ws of clients) {
      try { ws.close(); } catch {}
    }
    await app.close();
  }
}

run().catch((err) => {
  console.error('\nWS LOAD TEST FAILED:', err);
  process.exit(1);
});
