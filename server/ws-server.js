'use strict';

const crypto = require('crypto');
const { EventEmitter } = require('events');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_BYTES = 1024 * 1024; // 1 MB safety cap

function encodeFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

class WsClient extends EventEmitter {
  constructor(socket, req) {
    super();
    this.socket = socket;
    this.req = req;
    this.readyState = 1; // 1 = OPEN, 3 = CLOSED
    this.isAlive = true;
    this._buffer = Buffer.alloc(0);
    this._fragments = [];
    this._fragmentOpcode = 0;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._onClose());
    socket.on('error', (err) => {
      if (this.listenerCount('error') > 0) {
        this.emit('error', err);
      }
      this._onClose();
    });
  }

  send(data) {
    if (this.readyState !== 1 || this.socket.destroyed) return false;
    const payload =
      typeof data === 'string'
        ? Buffer.from(data, 'utf8')
        : Buffer.isBuffer(data)
          ? data
          : Buffer.from(JSON.stringify(data), 'utf8');
    try {
      this.socket.write(encodeFrame(0x1, payload));
      return true;
    } catch {
      return false;
    }
  }

  sendJson(obj) {
    return this.send(JSON.stringify(obj));
  }

  ping() {
    if (this.readyState !== 1 || this.socket.destroyed) return;
    try {
      this.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
    } catch {
      // Ignore write errors on closing sockets
    }
  }

  close(code = 1000, reason = '') {
    if (this.readyState === 3) return;
    this.readyState = 3;
    try {
      const reasonBuf = Buffer.from(reason, 'utf8').subarray(0, 123);
      const body = Buffer.alloc(2 + reasonBuf.length);
      body.writeUInt16BE(code, 0);
      reasonBuf.copy(body, 2);
      this.socket.end(encodeFrame(0x8, body));
    } catch {
      this.socket.destroy();
    }
  }

  terminate() {
    this.readyState = 3;
    if (!this.socket.destroyed) {
      this.socket.destroy();
    }
  }

  _onClose() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.emit('close');
  }

  _onData(chunk) {
    this._buffer = Buffer.concat([this._buffer, chunk]);
    if (this._buffer.length > MAX_FRAME_BYTES * 2) {
      this.close(1009, 'Message too large');
      return;
    }

    while (this._buffer.length >= 2) {
      const firstByte = this._buffer[0];
      const secondByte = this._buffer[1];
      const fin = (firstByte & 0x80) !== 0;
      const opcode = firstByte & 0x0f;
      const masked = (secondByte & 0x80) !== 0;
      let payloadLen = secondByte & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._buffer.length < 4) return;
        payloadLen = this._buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._buffer.length < 10) return;
        const bigLen = this._buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_FRAME_BYTES)) {
          this.close(1009, 'Message too large');
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_FRAME_BYTES) {
        this.close(1009, 'Message too large');
        return;
      }

      const maskOffset = offset;
      if (masked) offset += 4;
      if (this._buffer.length < offset + payloadLen) return;

      const payload = Buffer.from(this._buffer.subarray(offset, offset + payloadLen));
      if (masked) {
        const maskKey = this._buffer.subarray(maskOffset, maskOffset + 4);
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i & 3];
        }
      }

      this._buffer = this._buffer.subarray(offset + payloadLen);

      if (opcode === 0x8) {
        // Close
        this.close(1000);
        return;
      } else if (opcode === 0x9) {
        // Ping -> Pong
        if (!this.socket.destroyed) {
          this.socket.write(encodeFrame(0xa, payload));
        }
      } else if (opcode === 0xa) {
        // Pong
        this.isAlive = true;
      } else if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        if (opcode !== 0x0) {
          this._fragmentOpcode = opcode;
          this._fragments = [payload];
        } else {
          this._fragments.push(payload);
        }

        if (fin) {
          const full =
            this._fragments.length === 1
              ? this._fragments[0]
              : Buffer.concat(this._fragments);
          const msgOpcode = this._fragmentOpcode;
          this._fragments = [];
          this._fragmentOpcode = 0;
          if (msgOpcode === 0x1) {
            this.emit('message', full.toString('utf8'));
          } else {
            this.emit('message', full);
          }
        }
      }
    }
  }
}

class NativeWebSocketServer extends EventEmitter {
  constructor(server, options = {}) {
    super();
    this.path = options.path || '/ws';
    this.clients = new Set();
    this._onUpgrade = (req, socket, head) => this.handleUpgrade(req, socket, head);
    server.on('upgrade', this._onUpgrade);

    // Heartbeat every 30s to clean up dead connections
    this._heartbeat = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          this.clients.delete(client);
          client.terminate();
          continue;
        }
        client.isAlive = false;
        client.ping();
      }
    }, 30000);
    if (this._heartbeat.unref) this._heartbeat.unref();
  }

  handleUpgrade(req, socket, _head) {
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      socket.destroy();
      return;
    }

    if (url.pathname !== this.path) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const upgrade = String(req.headers.upgrade || '').toLowerCase();
    const key = req.headers['sec-websocket-key'];
    if (upgrade !== 'websocket' || !key) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ];
    socket.write(headers.join('\r\n'));

    const client = new WsClient(socket, req);
    this.clients.add(client);
    client.on('close', () => {
      this.clients.delete(client);
    });
    this.emit('connection', client, req, url);
  }

  close() {
    clearInterval(this._heartbeat);
    for (const client of this.clients) {
      client.close(1001, 'Server shutting down');
    }
    this.clients.clear();
  }
}

module.exports = { NativeWebSocketServer, WsClient, encodeFrame };
