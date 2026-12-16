const { performance } = require('node:perf_hooks');
const { webcrypto } = require('node:crypto');
const { WebSocket, WebSocketServer } = require('ws');

const MAX_ACTIVE_ROOMS = 32;
const MAX_RETAINED_ROOMS = 512;
const MAX_CONNECTIONS = 144;
const HEARTBEAT_INTERVAL = 15000;
const JOIN_TIMEOUT = 30000;

function sameOrigin(request) {
  if (!request.headers.host) return false;
  const secure = request.socket.encrypted || request.headers['x-forwarded-proto'] === 'https';
  const protocol = secure ? 'https:' : 'http:';
  try {
    return new URL(protocol + '//' + request.headers.host).origin === request.headers.origin;
  } catch {
    return false;
  }
}

async function attachMultiplayer(server) {
  const { codePattern, modes, roomCode } = await import('../cloud/protocol.mjs');
  const { Room, newRoomState } = await import('../cloud/room.mjs');
  const rooms = new Map();
  const peers = new Map();
  const sockets = new WebSocketServer({
    noServer: true, maxPayload: 2048, maxFragments: 16, perMessageDeflate: false,
  });

  server.on('upgrade', (request, socket, head) => {
    if (request.url.split('?')[0] !== '/multiplayer' || !sameOrigin(request) || peers.size >= MAX_CONNECTIONS) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(request, socket, head, client => sockets.emit('connection', client));
  });

  sockets.on('connection', socket => {
    const connectedAt = performance.now();
    const peer = {
      room: null, alive: true, connectedAt, messageWindow: connectedAt, messageCount: 0,
      send(packet, payload) {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (packet.type === 'pose' && socket.bufferedAmount > 4 * 1024) return;
        if (socket.bufferedAmount <= 64 * 1024) socket.send(payload ?? JSON.stringify(packet));
        else socket.terminate();
      },
      close(code, reason) { socket.close(code, reason); },
    };
    peers.set(socket, peer);
    const reject = code => peer.send({ type: 'error', code });
    socket.on('error', () => socket.terminate());
    socket.on('pong', () => { peer.alive = true; });
    socket.on('close', () => {
      peers.delete(socket);
      peer.room?.disconnect(peer);
    });

    socket.on('message', (data, binary) => {
      const now = performance.now();
      if (now - peer.messageWindow >= 1000) {
        peer.messageWindow = now;
        peer.messageCount = 0;
      }
      if (++peer.messageCount > 90) {
        socket.terminate();
        return;
      }
      if (binary) return;
      let message;
      try { message = JSON.parse(data.toString()); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (message.type === 'ping') {
        if (Number.isFinite(message.at)) peer.send({ type: 'pong', at: message.at, now: Date.now() });
        return;
      }
      if (peer.room) {
        if (message.type === 'create' || message.type === 'join') return reject('alreadyJoined');
        const error = peer.room.handle(peer, message);
        if (error) reject(error);
        return;
      }

      let room;
      if (message.type === 'create') {
        const active = [...rooms.values()].filter(candidate => candidate.online.size).length;
        if (active >= MAX_ACTIVE_ROOMS || rooms.size >= MAX_RETAINED_ROOMS || !modes.includes(message.mode)) return reject('unavailable');
        let code;
        do { code = roomCode(webcrypto); } while (rooms.has(code));
        room = new Room(code, newRoomState(message.mode, Date.now(), webcrypto), { random: webcrypto });
        rooms.set(code, room);
      } else if (message.type === 'join') {
        const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
        if (!codePattern.test(code)) return reject('badCode');
        room = rooms.get(code);
        if (!room) return reject('roomMissing');
      } else return;

      const error = room.enter(peer, message);
      if (error) reject(error);
      else peer.room = room;
    });
  });

  const heartbeat = setInterval(() => {
    const now = performance.now();
    for (const [socket, peer] of peers) {
      if (!peer.alive || (!peer.room && now - peer.connectedAt >= JOIN_TIMEOUT)) {
        socket.terminate();
        continue;
      }
      if (socket.readyState !== WebSocket.OPEN) continue;
      peer.alive = false;
      socket.ping();
    }
    for (const [code, room] of rooms) if (room.expired()) rooms.delete(code);
  }, HEARTBEAT_INTERVAL);
  heartbeat.unref();
  server.on('close', () => {
    clearInterval(heartbeat);
    for (const socket of peers.keys()) socket.terminate();
    sockets.close();
  });
}

module.exports = attachMultiplayer;
