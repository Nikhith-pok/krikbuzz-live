'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');
const { createDatabase, mapMatchRow } = require('./db');
const {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  extractBearerToken,
  sanitizeUser,
} = require('./auth');
const { isValidBucket } = require('./cricket');
const { getMatchMetadata } = require('./teams');
const { moderateChatMessage, answerMatchQuestion } = require('./ai');
const { SlidingWindowRateLimiter } = require('./ratelimit');
const { NativeWebSocketServer } = require('./ws-server');
const { MatchHub } = require('./hub');
const { MatchSimulator } = require('./simulator');

const PUBLIC_DIR = path.join(process.cwd(), 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        const err = new Error('Payload too large');
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON body');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function createApp(options = {}) {
  const dbPath = options.dbPath ?? config.dbPath;
  const autoSimulate = options.autoSimulate ?? config.autoSimulate;
  const db = createDatabase(dbPath);

  const chatLimiter = new SlidingWindowRateLimiter(5, 10 * 1000); // M5: 5 msgs per 10 seconds
  const askLimiter = new SlidingWindowRateLimiter(30, 60 * 1000);
  const cleanupTimer = setInterval(() => {
    chatLimiter.cleanup();
    askLimiter.cleanup();
  }, 60 * 1000);
  if (cleanupTimer.unref) cleanupTimer.unref();

  let simulator;
  const hub = new MatchHub({
    getBallsSince: (matchId, sinceSeq) => simulator.getBallsSince(matchId, sinceSeq),
    getMatchSummary: (matchId) => simulator.getScorecard(matchId),
  });
  simulator = new MatchSimulator({ db, hub });

  function getAuthUser(req) {
    const token = extractBearerToken(req);
    if (!token) return null;
    const payload = verifyToken(token);
    if (!payload || !payload.sub) return null;
    const row = db
      .prepare('SELECT id, email, name, role, created_at FROM users WHERE id = ?')
      .get(payload.sub);
    return row ? sanitizeUser(row) : null;
  }

  function requireAuth(req, res) {
    const user = getAuthUser(req);
    if (!user) {
      sendJson(res, 401, { error: 'Authentication required. Provide a valid Bearer token.' });
      return null;
    }
    return user;
  }

  function requireAdmin(req, res) {
    const user = requireAuth(req, res);
    if (!user) return null;
    if (user.role !== 'admin') {
      sendJson(res, 403, { error: 'Admin role required for this action.' });
      return null;
    }
    return user;
  }

  function getSummaries(matchId, cycle) {
    const rows = db
      .prepare(
        'SELECT innings, summary, highlights_json, source, created_at FROM innings_summaries WHERE match_id = ? AND cycle = ? ORDER BY innings ASC'
      )
      .all(matchId, cycle);
    return rows.map((r) => ({
      innings: r.innings,
      summary: r.summary,
      highlights: JSON.parse(r.highlights_json || '[]'),
      source: r.source,
      createdAt: r.created_at,
    }));
  }

  function getUserPredictions(matchId, cycle, userId) {
    if (!userId) return [];
    const rows = db
      .prepare(
        'SELECT id, match_id, cycle, innings, over, bucket, actual_runs, actual_bucket, points, scored_at, created_at FROM predictions WHERE match_id = ? AND cycle = ? AND user_id = ? ORDER BY innings ASC, over ASC'
      )
      .all(matchId, cycle, userId);
    return rows.map((r) => ({
      id: r.id,
      matchId: r.match_id,
      cycle: r.cycle,
      innings: r.innings,
      over: r.over,
      bucket: r.bucket,
      actualRuns: r.actual_runs,
      actualBucket: r.actual_bucket,
      points: r.points,
      scoredAt: r.scored_at,
      createdAt: r.created_at,
    }));
  }

  async function handleApi(req, res, url) {
    const method = req.method || 'GET';
    const pathname = url.pathname;

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      });
      res.end();
      return;
    }

    // 1. Health check
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        status: 'ok',
        instanceId: config.instanceId,
        uptimeSeconds: Math.round(process.uptime()),
        aiMode: config.geminiApiKey ? 'gemini+grounded-verifier' : 'deterministic-grounded',
        redisConfigured: Boolean(config.redisUrl),
      });
    }

    // 2. Auth: signup
    if (method === 'POST' && pathname === '/api/auth/signup') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const name = String(body.name || '').trim();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      if (!name || name.length < 2) {
        return sendJson(res, 400, { error: 'Please enter your name (at least 2 characters).' });
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }

      const id = `usr-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      // Server ALWAYS assigns role='fan' — client cannot self-elevate to admin
      db.prepare(
        'INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(id, email, hashPassword(password), name.slice(0, 60), 'fan', now);

      const user = { id, email, name: name.slice(0, 60), role: 'fan', createdAt: now };
      const token = signToken({ sub: user.id, email: user.email, role: user.role, name: user.name });
      return sendJson(res, 201, { token, user });
    }

    // 3. Auth: login
    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }

      const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!row || !verifyPassword(password, row.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      const user = sanitizeUser(row);
      const token = signToken({ sub: user.id, email: user.email, role: user.role, name: user.name });
      return sendJson(res, 200, { token, user });
    }

    // 4. Auth: me
    if (method === 'GET' && pathname === '/api/auth/me') {
      const user = requireAuth(req, res);
      if (!user) return;
      return sendJson(res, 200, { user });
    }

    // 5. Matches list (enriched with flags, series, toss, venue, weather, winProb!)
    if (method === 'GET' && pathname === '/api/matches') {
      const rows = db.prepare('SELECT * FROM matches ORDER BY created_at ASC').all();
      const matches = rows.map((row) => {
        const m = mapMatchRow(row);
        const sc = simulator.getScorecard(m.id);
        return {
          ...m,
          meta: getMatchMetadata(m.id),
          scorecard: sc,
          viewers: hub.getViewerCount(m.id),
        };
      });
      return sendJson(res, 200, { matches });
    }

    // 5b. Completed match results archive
    if (method === 'GET' && pathname === '/api/results') {
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit') || 15)));
      return sendJson(res, 200, { results: simulator.getRecentResults(limit) });
    }

    // Match-scoped routes
    const matchRoute = pathname.match(/^\/api\/matches\/([a-zA-Z0-9_-]+)(?:\/([a-zA-Z0-9_-]+))?$/);
    if (matchRoute) {
      const matchId = matchRoute[1];
      const subRoute = matchRoute[2] || '';
      const matchRow = simulator.getMatchRow(matchId);
      if (!matchRow) {
        return sendJson(res, 404, { error: `Match '${matchId}' not found.` });
      }

      // GET /api/matches/:id
      if (method === 'GET' && !subRoute) {
        const match = mapMatchRow(matchRow);
        const scorecard = simulator.getScorecard(matchId);
        const user = getAuthUser(req);
        const summaries = getSummaries(matchId, scorecard.cycle);
        const predictions = user ? getUserPredictions(matchId, scorecard.cycle, user.id) : [];
        return sendJson(res, 200, {
          match,
          meta: getMatchMetadata(matchId),
          scorecard,
          summaries,
          predictions,
        });
      }

      // GET /api/matches/:id/balls?since=<seq>
      if (method === 'GET' && subRoute === 'balls') {
        const sinceParam = url.searchParams.get('since');
        const since = sinceParam !== null ? Number(sinceParam) : 0;
        if (!Number.isFinite(since) || since < 0) {
          return sendJson(res, 400, { error: '`since` must be a non-negative integer.' });
        }
        const balls = simulator.getBallsSince(matchId, Math.floor(since));
        return sendJson(res, 200, {
          matchId,
          since: Math.floor(since),
          balls,
          lastSeq: matchRow.last_seq,
        });
      }

      // GET /api/matches/:id/summaries (G2)
      if (method === 'GET' && subRoute === 'summaries') {
        const scorecard = simulator.getScorecard(matchId);
        return sendJson(res, 200, {
          matchId,
          summaries: getSummaries(matchId, scorecard.cycle),
        });
      }

      // GET /api/matches/:id/predictions
      if (method === 'GET' && subRoute === 'predictions') {
        const user = getAuthUser(req);
        const scorecard = simulator.getScorecard(matchId);
        const predictions = user ? getUserPredictions(matchId, scorecard.cycle, user.id) : [];
        return sendJson(res, 200, {
          matchId,
          cycle: scorecard.cycle,
          currentInnings: scorecard.currentInnings,
          currentStartedOver: scorecard.currentStartedOver,
          nextPredictInnings: scorecard.nextPredictInnings,
          nextPredictOver: scorecard.nextPredictOver,
          predictions,
        });
      }

      // POST /api/matches/:id/predictions
      if (method === 'POST' && subRoute === 'predictions') {
        const user = requireAuth(req, res);
        if (!user) return;
        const body = await readJsonBody(req);
        const innings = Number(body.innings);
        const over = Number(body.over);
        const bucket = String(body.bucket || '').trim();

        if (!Number.isInteger(innings) || (innings !== 1 && innings !== 2)) {
          return sendJson(res, 400, { error: '`innings` must be 1 or 2.' });
        }
        if (!Number.isInteger(over) || over < 1 || over > 20) {
          return sendJson(res, 400, { error: '`over` must be an integer between 1 and 20.' });
        }
        if (!isValidBucket(bucket)) {
          return sendJson(res, 400, { error: '`bucket` must be one of: 0-5, 6-10, 11+.' });
        }

        const scorecard = simulator.getScorecard(matchId);
        if (scorecard.status === 'completed') {
          return sendJson(res, 409, { error: 'Match has ended. Wait for the next cycle to predict.' });
        }
        if (innings < scorecard.currentInnings) {
          return sendJson(res, 409, { error: `Innings ${innings} is already complete.` });
        }
        if (innings === scorecard.currentInnings && over <= scorecard.currentStartedOver) {
          return sendJson(res, 409, {
            error: `Over ${over} has already started and predictions are locked.`,
          });
        }

        const existing = db
          .prepare(
            'SELECT id FROM predictions WHERE match_id = ? AND cycle = ? AND user_id = ? AND innings = ? AND over = ?'
          )
          .get(matchId, scorecard.cycle, user.id, innings, over);
        if (existing) {
          return sendJson(res, 409, {
            error: `You have already submitted a prediction for Innings ${innings}, Over ${over}.`,
          });
        }

        const id = `pred-${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        try {
          db.prepare(
            `INSERT INTO predictions (id, match_id, cycle, user_id, innings, over, bucket, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(id, matchId, scorecard.cycle, user.id, innings, over, bucket, now);
        } catch (err) {
          if (String(err.message).includes('UNIQUE')) {
            return sendJson(res, 409, {
              error: `You have already submitted a prediction for Innings ${innings}, Over ${over}.`,
            });
          }
          throw err;
        }

        return sendJson(res, 201, {
          prediction: {
            id,
            matchId,
            cycle: scorecard.cycle,
            userId: user.id,
            innings,
            over,
            bucket,
            points: null,
            actualRuns: null,
            actualBucket: null,
            scoredAt: null,
            createdAt: now,
          },
        });
      }

      // GET /api/matches/:id/leaderboard
      if (method === 'GET' && subRoute === 'leaderboard') {
        return sendJson(res, 200, {
          matchId,
          leaderboard: simulator.getLeaderboard(matchId),
        });
      }

      // GET /api/matches/:id/chat
      if (method === 'GET' && subRoute === 'chat') {
        const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 60)));
        const rows = db
          .prepare(
            'SELECT id, match_id, user_id, user_name, user_role, text, created_at FROM chat_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT ?'
          )
          .all(matchId, limit)
          .reverse();
        const messages = rows.map((r) => ({
          id: r.id,
          matchId: r.match_id,
          userId: r.user_id,
          userName: r.user_name,
          role: r.user_role,
          text: r.text,
          createdAt: r.created_at,
        }));
        return sendJson(res, 200, { matchId, messages });
      }

      // POST /api/matches/:id/chat (rate limit 5/10s + AI moderation HTTP 422)
      if (method === 'POST' && subRoute === 'chat') {
        const user = requireAuth(req, res);
        if (!user) return;

        const body = await readJsonBody(req);
        const text = String(body.text || '').trim();
        if (!text) {
          return sendJson(res, 400, { error: 'Message text cannot be empty.' });
        }
        if (text.length > 500) {
          return sendJson(res, 400, { error: 'Message must be 500 characters or fewer.' });
        }

        // Check rate limit first: 5 messages per 10 seconds
        const rl = chatLimiter.check(`${user.id}:${matchId}`);
        if (!rl.allowed) {
          return sendJson(
            res,
            429,
            {
              error: `Slow down! Rate limit is 5 messages per 10 seconds. Try again in ${rl.retryAfterSeconds}s.`,
              retryAfterSeconds: rl.retryAfterSeconds,
            },
            { 'Retry-After': String(rl.retryAfterSeconds) }
          );
        }

        // AI moderation: block abuse with HTTP 422 before saving or broadcasting
        const mod = await moderateChatMessage(text);
        if (!mod.allowed) {
          return sendJson(res, 422, {
            error: mod.reason,
            moderated: true,
            category: mod.category,
            source: mod.source,
          });
        }

        const id = `msg-${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        db.prepare(
          'INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).run(id, matchId, user.id, user.name, user.role, text, now);

        const message = {
          id,
          matchId,
          userId: user.id,
          userName: user.name,
          role: user.role,
          text,
          createdAt: now,
        };
        hub.broadcastEvent(matchId, { type: 'chat', matchId, message });
        return sendJson(res, 201, { message });
      }

      // POST /api/matches/:id/ask
      if (method === 'POST' && subRoute === 'ask') {
        const ip = req.socket.remoteAddress || 'anon';
        const user = getAuthUser(req);
        const rl = askLimiter.check(user ? user.id : ip);
        if (!rl.allowed) {
          return sendJson(
            res,
            429,
            { error: 'Too many questions. Please wait a few seconds.' },
            { 'Retry-After': String(rl.retryAfterSeconds) }
          );
        }

        const body = await readJsonBody(req);
        const question = String(body.question || '').trim();
        if (!question) {
          return sendJson(res, 400, { error: 'Please provide a `question`.' });
        }

        const scorecard = simulator.getScorecard(matchId);
        const cycleBalls = simulator.getCycleBalls(matchId, scorecard.cycle);
        const result = await answerMatchQuestion(question, scorecard, cycleBalls);
        return sendJson(res, 200, {
          matchId,
          question,
          answer: result.answer,
          grounded: result.grounded,
          refused: result.refused,
          source: result.source,
        });
      }

      // POST /api/matches/:id/simulate (ADMIN ONLY)
      if (method === 'POST' && subRoute === 'simulate') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        const body = await readJsonBody(req);
        const result = simulator.simulateBall(matchId, body);
        if (!result) {
          return sendJson(res, 404, { error: 'Match not found.' });
        }
        return sendJson(res, 201, result);
      }

      // POST /api/matches/:id/simulator (ADMIN ONLY extra controls)
      if (method === 'POST' && subRoute === 'simulator') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        const body = await readJsonBody(req);
        const action = String(body.action || '').toLowerCase();
        if (action === 'pause') {
          simulator.setPaused(true, matchId);
          return sendJson(res, 200, { paused: true });
        }
        if (action === 'resume') {
          simulator.setPaused(false, matchId);
          return sendJson(res, 200, { paused: false });
        }
        if (action === 'next-over') {
          const out = simulator.simulateOver(matchId);
          return sendJson(res, 200, out);
        }
        return sendJson(res, 400, { error: 'Invalid action. Use pause, resume, or next-over.' });
      }
    }

    return sendJson(res, 404, { error: `Route not found: ${method} ${pathname}` });
  }

  function serveStatic(req, res, url) {
    let reqPath = decodeURIComponent(url.pathname);
    if (reqPath === '/') reqPath = '/index.html';

    // Prevent path traversal
    const safePath = path.normalize(path.join(PUBLIC_DIR, reqPath));
    if (!safePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    let targetFile = safePath;
    if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
      // SPA fallback for client routes (skip missing asset extensions)
      if (path.extname(reqPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      targetFile = path.join(PUBLIC_DIR, 'index.html');
    }

    const ext = path.extname(targetFile).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
    };
    if (reqPath === '/sw.js') {
      headers['Cache-Control'] = 'no-cache';
      headers['Service-Worker-Allowed'] = '/';
    } else if (ext === '.html' || ext === '.js' || ext === '.css') {
      headers['Cache-Control'] = 'no-cache';
    } else {
      headers['Cache-Control'] = 'public, max-age=86400';
    }

    const stream = fs.createReadStream(targetFile);
    res.writeHead(200, headers);
    stream.pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      return sendJson(res, 400, { error: 'Malformed URL' });
    }

    try {
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else {
        serveStatic(req, res, url);
      }
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) {
        console.error('[server] unhandled error:', err);
      }
      if (!res.headersSent) {
        sendJson(res, status, {
          error: status >= 500 ? 'Internal server error.' : err.message,
        });
      }
    }
  });

  const wss = new NativeWebSocketServer(server, { path: '/ws' });
  wss.on('connection', (ws, _req, url) => {
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = url.searchParams.get('since');
    const sinceSeq = sinceParam !== null ? Number(sinceParam) : 0;
    hub.register(ws, matchId, Number.isFinite(sinceSeq) && sinceSeq > 0 ? sinceSeq : 0);
  });

  if (autoSimulate) {
    simulator.start();
  }

  function close() {
    clearInterval(cleanupTimer);
    simulator.stop();
    wss.close();
    hub.close();
    return new Promise((resolve) => {
      server.close(() => {
        try {
          db.close();
        } catch {
          // ignore
        }
        resolve();
      });
    });
  }

  return { server, db, hub, simulator, wss, close };
}

if (require.main === module) {
  const app = createApp();
  app.server.listen(config.port, config.host, () => {
    console.log('');
    console.log('  ╔══════════════════════════════════════════════════════════╗');
    console.log(`  ║  🏏 Krikbuzz Live running at http://localhost:${String(config.port).padEnd(10)} ║`);
    console.log(`  ║  WebSocket hub: ws://localhost:${String(config.port).padEnd(4)}/ws?matchId=demo        ║`);
    console.log(`  ║  AI mode: ${(config.geminiApiKey ? 'Gemini + Grounding Verifier' : 'Deterministic Grounded Engine').padEnd(46)} ║`);
    console.log(`  ║  Admin login: ${config.adminEmail.padEnd(42)} ║`);
    console.log('  ╚══════════════════════════════════════════════════════════╝');
    console.log('');
  });

  const shutdown = () => {
    console.log('\n[krikbuzz] shutting down gracefully...');
    app.close().then(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createApp };
