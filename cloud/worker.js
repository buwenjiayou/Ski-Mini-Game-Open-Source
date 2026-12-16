import { DurableObject } from 'cloudflare:workers';
import { codePattern, modes, roomCode, roomRetention } from './protocol.mjs';
import { Room, newRoomState } from './room.mjs';

const handshakeTime = 10000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/multiplayer') return env.ASSETS.fetch(request);
    if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket required', { status: 426 });
    }
    if (request.headers.get('Origin') !== url.origin) return new Response('Origin denied', { status: 403 });

    const mode = url.searchParams.get('create');
    const code = url.searchParams.get('join');
    if (mode && !code && modes.includes(mode)) {
      for (let attempt = 0; attempt < 4; attempt++) {
        const response = await env.ROOMS.getByName(roomCode()).fetch(request);
        if (response.status !== 409) return response;
      }
      return new Response('Try again', { status: 503 });
    }
    if (!mode && codePattern.test(code || '')) return env.ROOMS.getByName(code).fetch(request);
    return new Response('Invalid room request', { status: 400 });
  },
};

export class SkiRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sessions = new Map();
    this.sql.exec('CREATE TABLE IF NOT EXISTS lobby (id INTEGER PRIMARY KEY, state TEXT NOT NULL)');
    const saved = this.sql.exec('SELECT state FROM lobby WHERE id = 1').toArray()[0];
    this.room = saved ? this.loadRoom(JSON.parse(saved.state)) : this.migrateRoom();
    for (const socket of ctx.getWebSockets()) {
      const attachment = socket.deserializeAttachment();
      const peer = this.session(socket);
      if (attachment?.memberId && this.room) {
        this.room.restore(peer, attachment.memberId);
        if (peer.member) continue;
      }
      if (attachment?.action) {
        peer.action = attachment.action;
        peer.expiresAt = attachment.expiresAt;
      } else {
        this.sessions.delete(socket);
        socket.close(1012, 'Room updated');
      }
    }
    if (this.room?.state.host && !this.room.online.size) this.room.retainEmpty(Date.now());
  }

  migrateRoom() {
    if (!this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'room'").toArray().length) return null;
    const old = this.sql.exec('SELECT mode, seed FROM room WHERE id = 1').toArray()[0];
    if (!old) return null;
    const state = { ...old, expiresAt: Date.now() + roomRetention, startsAt: 0, host: null, members: [], messages: [] };
    const room = this.loadRoom(state);
    this.ctx.storage.transactionSync(() => {
      room.save(state);
      this.sql.exec('DELETE FROM room WHERE id = 1');
    });
    return room;
  }

  loadRoom(state) {
    return new Room(this.ctx.id.name, state, { save: current => {
      this.sql.exec('INSERT OR REPLACE INTO lobby (id, state) VALUES (1, ?)', JSON.stringify(current));
    } });
  }

  session(socket) {
    const peer = {
      send(packet, payload) {
        if (socket.readyState !== WebSocket.OPEN) return;
        try { socket.send(payload ?? JSON.stringify(packet)); } catch { /* The close event removes the session. */ }
      },
      close(code, reason) {
        if (socket.readyState === WebSocket.OPEN) socket.close(code, reason);
      },
    };
    this.sessions.set(socket, peer);
    return peer;
  }

  async scheduleAlarm() {
    const current = await this.ctx.storage.getAlarm();
    let next = this.room && !this.room.online.size ? this.room.state.expiresAt : Infinity;
    for (const peer of this.sessions.values()) {
      if (!peer.member && peer.expiresAt != null) next = Math.min(next, peer.expiresAt);
    }
    if (Number.isFinite(next)) {
      if (next !== current) await this.ctx.storage.setAlarm(next);
    } else if (current !== null) await this.ctx.storage.deleteAlarm();
  }

  async fetch(request) {
    const mode = new URL(request.url).searchParams.get('create');
    if (mode && ((this.room && !this.room.expired()) || this.sessions.size)) {
      return new Response('Room code collision', { status: 409 });
    }
    if (this.sessions.size >= 8) return new Response('Room busy', { status: 503 });

    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    const peer = this.session(server);
    peer.action = mode ? { type: 'create', mode } : { type: 'join' };
    peer.expiresAt = Date.now() + handshakeTime;
    server.serializeAttachment({ action: peer.action, expiresAt: peer.expiresAt });
    await this.scheduleAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, data) {
    const peer = this.sessions.get(socket);
    if (!peer) return;
    const now = Date.now();
    if (now - (peer.windowStart ?? 0) >= 1000) {
      peer.windowStart = now;
      peer.messageCount = 0;
    }
    if (++peer.messageCount > 90 || typeof data !== 'string' || data.length > 2048) {
      peer.close(1008, 'Message limit exceeded');
      await this.remove(socket);
      return;
    }
    let message;
    try { message = JSON.parse(data); } catch { return; }
    if (!message || typeof message !== 'object') return;
    if (message.type === 'ping') {
      if (Number.isFinite(message.at)) peer.send({ type: 'pong', at: message.at, now });
      return;
    }
    if (peer.member) {
      const error = this.room.handle(peer, message, now);
      if (error) peer.send({ type: 'error', code: error });
      return;
    }
    if (peer.action.type !== message.type) return;
    if (peer.expiresAt <= now) {
      peer.close(1008, 'Join timed out');
      await this.remove(socket);
      return;
    }
    if (peer.action.type === 'create') this.room = this.loadRoom(newRoomState(peer.action.mode, now));
    const error = this.room ? this.room.enter(peer, message, now) : 'roomMissing';
    if (error) {
      peer.send({ type: 'error', code: error });
      peer.close(1000, error);
      await this.remove(socket);
      return;
    }
    socket.serializeAttachment({ memberId: peer.member.id });
    await this.scheduleAlarm();
  }

  async remove(socket) {
    const peer = this.sessions.get(socket);
    if (!peer) return;
    this.sessions.delete(socket);
    const empty = peer.member && this.room.disconnect(peer);
    if (empty || !peer.member) await this.scheduleAlarm();
  }

  async webSocketClose(socket, code, reason) {
    await this.remove(socket);
    if (socket.readyState !== WebSocket.CLOSING) return;
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) socket.close(code, reason);
    else socket.close();
  }

  async webSocketError(socket) {
    this.sessions.get(socket)?.close(1011, 'Connection lost');
    await this.remove(socket);
  }

  async alarm() {
    const now = Date.now();
    for (const [socket, peer] of this.sessions) {
      if (peer.member || peer.expiresAt > now) continue;
      peer.close(1008, 'Join timed out');
      this.sessions.delete(socket);
    }
    if (this.room?.expired(now)) {
      this.sql.exec('DELETE FROM lobby WHERE id = 1');
      this.room = null;
    }
    await this.scheduleAlarm();
  }
}
