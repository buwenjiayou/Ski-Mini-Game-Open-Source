import { capacity, startDelay, roomRetention, expeditionSeed, safeOutfit, safePose } from './protocol.mjs';

export function newRoomState(mode, now, random = globalThis.crypto) {
  const pick = random.getRandomValues(new Uint32Array(1))[0] % 999998 + 1;
  const seed = pick >= expeditionSeed ? pick + 1 : pick;
  return { mode, seed, expiresAt: now + roomRetention, startsAt: 0, host: null, members: [], messages: [] };
}

export class Room {
  constructor(code, state, { save = () => {}, random = globalThis.crypto } = {}) {
    this.code = code;
    this.state = state;
    this.save = save;
    this.random = random;
    this.online = new Map();
  }

  expired(now = Date.now()) {
    return this.online.size === 0 && this.state.expiresAt <= now;
  }

  restore(peer, id) {
    const member = this.state.members.find(candidate => candidate.id === id);
    if (!member) return;
    peer.member = member;
    this.online.set(id, peer);
  }

  connected() {
    return this.state.members.filter(member => this.online.has(member.id));
  }

  roster(joined) {
    const { mode, seed, startsAt, host, messages } = this.state;
    const members = this.connected();
    const players = members.map(member => member.id);
    const summary = members.map(({ id, slot, outfit, ready, playing }) => ({ id, slot, outfit, ready, playing: !!playing }));
    for (const member of members) {
      const peer = this.online.get(member.id);
      peer.send({
        type: 'room', code: this.code, mode, seed, startsAt, host, capacity, players, members: summary,
        self: member.id, resumeToken: member.token, ...(peer === joined ? { history: messages } : {}),
      });
    }
  }

  broadcast(packet, except) {
    const payload = JSON.stringify(packet);
    for (const peer of this.online.values()) {
      if (peer !== except && (packet.type !== 'pose' || peer.member.playing)) peer.send(packet, payload);
    }
  }

  enter(peer, { outfit, resumeToken, takeover }, now = Date.now()) {
    if (this.expired(now)) return 'roomMissing';
    let member = typeof resumeToken === 'string' && this.state.members.find(candidate => candidate.token === resumeToken);
    if (member && this.online.has(member.id) && takeover !== true) return 'alreadyOpen';
    if (this.state.startsAt) return 'roomStarted';
    if (!member && this.online.size >= capacity) return 'roomFull';
    if (!member) {
      let slot = Array.from({ length: capacity }, (_, index) => index)
        .find(index => !this.state.members.some(candidate => candidate.slot === index));
      if (slot === undefined) {
        const offline = this.state.members.find(candidate => !this.online.has(candidate.id));
        slot = offline.slot;
        this.state.members = this.state.members.filter(candidate => candidate !== offline);
      }
      member = { id: this.random.randomUUID(), token: this.random.randomUUID(), slot, ready: false, playing: false, outfit: safeOutfit(outfit) };
      this.state.members.push(member);
    } else {
      const previous = this.online.get(member.id);
      if (previous) previous.close(4001, 'Session resumed');
      member.outfit = safeOutfit(outfit);
      member.playing = member.ready = false;
    }
    this.online.set(member.id, peer);
    peer.member = member;
    if (!this.online.has(this.state.host)) this.state.host = member.id;
    this.save(this.state);
    this.roster(peer);
    return null;
  }

  handle(peer, message, now = Date.now()) {
    const member = peer.member;
    if (this.online.get(member.id) !== peer) return null;
    switch (message.type) {
      case 'outfit': {
        const outfit = safeOutfit(message.outfit);
        if (Object.keys(outfit).every(field => outfit[field] === member.outfit[field])) break;
        member.outfit = outfit;
        this.save(this.state);
        this.roster();
        break;
      }
      case 'ready':
        if (!this.state.startsAt && typeof message.ready === 'boolean' && member.ready !== message.ready) {
          member.ready = message.ready;
          this.save(this.state);
          this.roster();
        }
        break;
      case 'start': {
        const connected = this.connected();
        if (member.id !== this.state.host) return 'notHost';
        if (this.state.startsAt) return 'roomStarted';
        if (connected.length < 2) return 'needPlayers';
        if (connected.some(player => !player.ready)) return 'needReady';
        this.state.startsAt = now + startDelay;
        for (const player of connected) player.playing = true;
        this.save(this.state);
        this.broadcast({ type: 'start', at: this.state.startsAt });
        break;
      }
      case 'chat': {
        const body = typeof message.text === 'string' ? message.text.trim().slice(0, 160) : '';
        if (!body || (peer.lastChat ?? 0) + 500 > now) break;
        peer.lastChat = now;
        const packet = { type: 'chat', id: member.id, slot: member.slot, text: body, at: now };
        this.state.messages.push(packet);
        if (this.state.messages.length > 30) this.state.messages.shift();
        this.save(this.state);
        this.broadcast(packet);
        break;
      }
      case 'finish': {
        if (!member.playing || now < this.state.startsAt) break;
        member.playing = false;
        member.ready = false;
        if (!this.connected().some(player => player.playing)) this.resetRun();
        this.save(this.state);
        this.roster();
        break;
      }
      case 'pose': {
        if (!member.playing || now < this.state.startsAt) break;
        // Allow packets delayed together by the network while bounding the relay rate.
        const credit = Math.min(4, (peer.poseCredit ?? 4) + Math.max(0, now - (peer.lastPose ?? now)) * 0.024);
        if (credit < 1) break;
        const pose = safePose(message, member.id);
        if (!pose || pose.time <= (peer.lastSample ?? -1)) break;
        peer.lastSample = pose.time;
        peer.lastPose = now;
        peer.poseCredit = credit - 1;
        this.broadcast(pose, peer);
        break;
      }
    }
    return null;
  }

  resetRun() {
    this.state.startsAt = 0;
    for (const member of this.state.members) member.playing = member.ready = false;
  }

  retainEmpty(now) {
    this.resetRun();
    this.state.host = null;
    this.state.expiresAt = now + roomRetention;
    this.save(this.state);
  }

  disconnect(peer, now = Date.now()) {
    const id = peer.member?.id;
    if (!id || this.online.get(id) !== peer) return false;
    this.online.delete(id);
    const cancelled = this.state.startsAt > now;
    if (!this.online.size) {
      this.retainEmpty(now);
      return true;
    }
    peer.member.playing = peer.member.ready = false;
    if (this.state.startsAt && (cancelled || !this.connected().some(member => member.playing))) this.resetRun();
    if (this.state.host === id) this.state.host = this.connected()[0]?.id ?? null;
    this.save(this.state);
    if (cancelled) this.broadcast({ type: 'cancel' });
    this.roster();
    return false;
  }
}
