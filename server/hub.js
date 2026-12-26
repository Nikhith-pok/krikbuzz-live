'use strict';

const net = require('net');
const config = require('./config');

/**
 * Minimal zero-dependency Redis RESP2 pub/sub bridge (G1: scale WS hub across instances).
 */
class RedisPubSubBridge {
  constructor(redisUrl, instanceId, onMessage) {
    this.redisUrl = redisUrl;
    this.instanceId = instanceId;
    this.onMessage = onMessage;
    this.pubSocket = null;
    this.subSocket = null;
    this.connected = false;
    this._subBuffer = '';
    this._connect();
  }

  _parseUrl() {
    const u = new URL(this.redisUrl);
    return {
      host: u.hostname || '127.0.0.1',
      port: Number(u.port || 6379),
      password: u.password ? decodeURIComponent(u.password) : null,
    };
  }

  _encodeCommand(args) {
    let out = `*${args.length}\r\n`;
    for (const arg of args) {
      const s = String(arg);
      out += `$${Buffer.byteLength(s, 'utf8')}\r\n${s}\r\n`;
    }
    return out;
  }

  _connect() {
    let cfg;
    try {
      cfg = this._parseUrl();
    } catch {
      return;
    }

    const connectSocket = (role) => {
      const sock = net.createConnection({ host: cfg.host, port: cfg.port });
      sock.setKeepAlive(true);
      sock.on('error', () => {
        this.connected = false;
      });
      sock.on('close', () => {
        this.connected = false;
        setTimeout(() => this._connect(), 5000).unref?.();
      });
      sock.on('connect', () => {
        if (cfg.password) {
          sock.write(this._encodeCommand(['AUTH', cfg.password]));
        }
        if (role === 'sub') {
          sock.write(this._encodeCommand(['PSUBSCRIBE', 'krikbuzz:match:*']));
          this.connected = true;
        }
      });
      return sock;
    };

    this.pubSocket = connectSocket('pub');
    this.subSocket = connectSocket('sub');
    this.subSocket.on('data', (chunk) => this._handleSubData(chunk));
  }

  _handleSubData(chunk) {
    this._subBuffer += chunk.toString('utf8');
    // Parse RESP arrays for pmessage notifications
    while (this._subBuffer.includes('\r\n')) {
      if (!this._subBuffer.startsWith('*')) {
        const idx = this._subBuffer.indexOf('\r\n');
        this._subBuffer = this._subBuffer.slice(idx + 2);
        continue;
      }
      const parsed = this._tryParseResp(this._subBuffer);
      if (!parsed) break;
      this._subBuffer = this._subBuffer.slice(parsed.consumed);
      if (
        Array.isArray(parsed.value) &&
        parsed.value[0] === 'pmessage' &&
        parsed.value.length >= 4
      ) {
        const channel = parsed.value[2];
        const rawPayload = parsed.value[3];
        const matchId = channel.replace('krikbuzz:match:', '');
        try {
          const envelope = JSON.parse(rawPayload);
          if (envelope.originInstance !== this.instanceId && envelope.message) {
            this.onMessage(matchId, envelope.message);
          }
        } catch {
          // Ignore malformed pub/sub frames
        }
      }
    }
  }

  _tryParseResp(buf) {
    const firstEnd = buf.indexOf('\r\n');
    if (firstEnd === -1) return null;
    const prefix = buf[0];
    if (prefix === '*') {
      const count = Number(buf.slice(1, firstEnd));
      if (!Number.isFinite(count) || count < 0) return null;
      let offset = firstEnd + 2;
      const items = [];
      for (let i = 0; i < count; i++) {
        const sub = this._tryParseResp(buf.slice(offset));
        if (!sub) return null;
        items.push(sub.value);
        offset += sub.consumed;
      }
      return { value: items, consumed: offset };
    }
    if (prefix === '$') {
      const len = Number(buf.slice(1, firstEnd));
      if (len === -1) return { value: null, consumed: firstEnd + 2 };
      const start = firstEnd + 2;
      const end = start + len;
      if (buf.length < end + 2) return null;
      return { value: buf.slice(start, end), consumed: end + 2 };
    }
    if (prefix === '+' || prefix === ':' || prefix === '-') {
      return { value: buf.slice(1, firstEnd), consumed: firstEnd + 2 };
    }
    return null;
  }

  publish(matchId, message) {
    if (!this.pubSocket || this.pubSocket.destroyed) return;
    const payload = JSON.stringify({
      originInstance: this.instanceId,
      message,
    });
    this.pubSocket.write(
      this._encodeCommand(['PUBLISH', `krikbuzz:match:${matchId}`, payload])
    );
  }

  close() {
    this.pubSocket?.destroy();
    this.subSocket?.destroy();
  }
}

/**
 * WebSocket room hub with ordered replay (buffer + catch-up + live dedupe)
 * and optional Redis pub/sub cross-instance fan-out.
 */
class MatchHub {
  constructor({ getBallsSince, getMatchSummary }) {
    this.getBallsSince = getBallsSince;
    this.getMatchSummary = getMatchSummary;
    this.rooms = new Map(); // matchId -> Set<entry>
    this.instanceId = config.instanceId;
    this.redis = null;

    if (config.redisUrl) {
      this.redis = new RedisPubSubBridge(
        config.redisUrl,
        this.instanceId,
        (matchId, message) => {
          this._deliverLocal(matchId, message);
        }
      );
    }
  }

  register(ws, matchId, sinceSeq = 0) {
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }

    const entry = {
      ws,
      matchId,
      state: 'syncing',
      lastSentSeq: Number.isFinite(sinceSeq) && sinceSeq > 0 ? Math.floor(sinceSeq) : 0,
      pendingLive: [],
    };

    room.add(entry);

    ws.on('error', () => {
      room.delete(entry);
      if (room.size === 0) {
        this.rooms.delete(matchId);
      }
    });

    ws.on('close', () => {
      room.delete(entry);
      if (room.size === 0) {
        this.rooms.delete(matchId);
      }
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8'));
      } catch {
        return;
      }
      if (msg.type === 'ping') {
        ws.sendJson({ type: 'pong', serverTime: Date.now() });
      } else if (msg.type === 'sync') {
        const reqSince = Number(msg.since);
        this.replayForClient(entry, Number.isFinite(reqSince) && reqSince >= 0 ? Math.floor(reqSince) : entry.lastSentSeq);
      }
    });

    const summary = this.getMatchSummary(matchId);
    ws.sendJson({
      type: 'hello',
      matchId,
      instanceId: this.instanceId,
      serverTime: Date.now(),
      lastSeq: summary ? summary.lastSeq : 0,
      connectedFans: room.size,
    });

    // Immediately replay missed balls in strict seq order before switching to live
    this.replayForClient(entry, entry.lastSentSeq);
    this._broadcastPresence(matchId);
    return entry;
  }

  replayForClient(entry, sinceSeq) {
    if (entry.ws.readyState !== 1) return;
    entry.state = 'syncing';
    entry.lastSentSeq = sinceSeq;

    const missed = this.getBallsSince(entry.matchId, sinceSeq);
    let replayedCount = 0;

    for (const ball of missed) {
      if (ball.seq > entry.lastSentSeq) {
        entry.ws.sendJson({
          type: 'ball',
          matchId: entry.matchId,
          seq: ball.seq,
          replay: true,
          ball,
        });
        entry.lastSentSeq = ball.seq;
        replayedCount += 1;
      }
    }

    // Drain any live balls that arrived during replay without duplicating or dropping any
    if (entry.pendingLive.length > 0) {
      const sorted = entry.pendingLive.sort((a, b) => a.seq - b.seq);
      entry.pendingLive = [];
      for (const msg of sorted) {
        if (msg.seq > entry.lastSentSeq) {
          entry.ws.sendJson(msg);
          entry.lastSentSeq = msg.seq;
        }
      }
    }

    entry.state = 'live';
    const summary = this.getMatchSummary(entry.matchId);
    entry.ws.sendJson({
      type: 'sync_complete',
      matchId: entry.matchId,
      replayed: replayedCount,
      lastSeq: Math.max(entry.lastSentSeq, summary ? summary.lastSeq : 0),
      scorecard: summary,
    });
  }

  broadcastBall(matchId, ball, scorecard) {
    const message = {
      type: 'ball',
      matchId,
      seq: ball.seq,
      replay: false,
      ball,
      scorecard,
      sentAt: Date.now(),
    };
    this._deliverLocal(matchId, message);
    this.redis?.publish(matchId, message);
  }

  broadcastEvent(matchId, message) {
    this._deliverLocal(matchId, message);
    this.redis?.publish(matchId, message);
  }

  _deliverLocal(matchId, message) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payload = JSON.stringify(message);
    for (const entry of room) {
      if (entry.ws.readyState !== 1) continue;
      if (message.type === 'ball') {
        if (entry.state === 'syncing') {
          entry.pendingLive.push(message);
          continue;
        }
        if (message.seq <= entry.lastSentSeq) continue;
        entry.lastSentSeq = message.seq;
      }
      entry.ws.send(payload);
    }
  }

  _broadcastPresence(matchId) {
    const count = this.getViewerCount(matchId);
    this._deliverLocal(matchId, {
      type: 'presence',
      matchId,
      viewers: count,
    });
  }

  getViewerCount(matchId) {
    const room = this.rooms.get(matchId);
    return room ? room.size : 0;
  }

  close() {
    this.redis?.close();
  }
}

module.exports = { MatchHub };
