const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { on, once } = require('node:events');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const vm = require('node:vm');
const { WebSocket } = require('ws');
const attachMultiplayer = require('./multiplayer');

test('private rooms keep their invitations and synchronize a ready lobby and its run', { timeout: 18000 }, async t => {
  const worker = process.env.SKI_MULTIPLAYER_CHECK_URL;
  let origin = worker && new URL(worker).origin;
  if (!origin) {
    const server = createServer();
    await attachMultiplayer(server);
    server.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    origin = 'http://127.0.0.1:' + server.address().port;
  }

  function endpoint(message) {
    const url = new URL('/multiplayer', origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    if (worker && message.type === 'create') url.searchParams.set('create', message.mode);
    if (worker && message.type === 'join') url.searchParams.set('join', message.code.toUpperCase());
    return url;
  }

  const foreign = new WebSocket(endpoint({ type: 'create', mode: 'pro' }), { origin: 'https://example.test' });
  t.after(() => foreign.terminate());
  await once(foreign, 'error');

  async function open(message) {
    const socket = new WebSocket(endpoint(message), { origin });
    const inbox = on(socket, 'message', { signal: AbortSignal.timeout(14000) });
    t.after(() => {
      socket.terminate();
      return inbox.return();
    });
    const first = once(socket, 'open');
    await first;
    const client = {
      send: packet => socket.send(JSON.stringify(packet)),
      receive: async () => JSON.parse((await inbox.next()).value[0]),
      close: async () => {
        if (socket.readyState === WebSocket.CLOSED) return;
        const closed = once(socket, 'close');
        socket.close();
        await closed;
      },
    };
    client.send(message);
    return client;
  }

  const creator = await open({ type: 'create', mode: 'pro', outfit: { coat: 1, helmet: 4, skis: 20 } });
  const room = await creator.receive();
  assert.equal(room.type, 'room');
  assert.equal(room.mode, 'pro');
  assert.equal(room.self, room.host);
  assert.equal(room.capacity, 4);
  assert.match(room.code, /^[A-HJ-NP-Z2-9]{4}$/);
  assert.ok(room.seed >= 1 && room.seed <= 999999 && room.seed !== 620417);
  assert.deepEqual(room.members, [{ id: room.self, slot: 0, ready: false, playing: false,
    outfit: { coat: 1, helmet: 4, skis: 0, pack: 0, coatPattern: 0, skiPattern: 0 } }]);
  assert.equal(typeof room.resumeToken, 'string');

  creator.send({ type: 'start' });
  assert.deepEqual(await creator.receive(), { type: 'error', code: 'needPlayers' });
  creator.send({ type: 'ready', ready: true });
  assert.equal((await creator.receive()).members[0].ready, true);
  creator.send({ type: 'chat', text: '  滑雪集合 ⛷  ' });
  const originalChat = await creator.receive();
  assert.equal(originalChat.text, '滑雪集合 ⛷');
  await creator.close();

  const guest = await open({ type: 'join', code: room.code.toLowerCase() });
  const viaInvite = await guest.receive();
  assert.equal(viaInvite.code, room.code);
  assert.equal(viaInvite.seed, room.seed);
  assert.deepEqual(viaInvite.history, [originalChat]);
  assert.equal(viaInvite.host, viaInvite.self);
  assert.notEqual(viaInvite.resumeToken, room.resumeToken);
  assert.ok(!JSON.stringify(viaInvite).includes(room.resumeToken));

  const rejoined = await open({ type: 'join', code: room.code, resumeToken: room.resumeToken });
  const resumed = await rejoined.receive();
  assert.equal(resumed.self, room.self);
  assert.equal(resumed.host, viaInvite.self);
  assert.equal(resumed.members[0].ready, false);
  assert.equal(resumed.members[0].slot, room.members[0].slot);
  assert.deepEqual((await guest.receive()).members, resumed.members);

  const clients = [guest, rejoined];
  const players = resumed.players.slice();
  for (let count = players.length; count < room.capacity; count++) {
    const client = await open({ type: 'join', code: room.code });
    const joined = await client.receive();
    players.push(joined.self);
    assert.deepEqual(joined.players, players);
    assert.equal(joined.seed, room.seed);
    for (const previous of clients) assert.deepEqual((await previous.receive()).players, players);
    clients.push(client);
  }
  const overflow = await open({ type: 'join', code: room.code });
  assert.deepEqual(await overflow.receive(), { type: 'error', code: 'roomFull' });
  await overflow.close();

  const visitor = await open({ type: 'create', mode: 'beginner' });
  const privateRoom = await visitor.receive();
  assert.equal(privateRoom.mode, 'beginner');
  assert.notEqual(privateRoom.code, room.code);
  rejoined.send({ type: 'chat', text: '<雪友> ' + '山'.repeat(180) });
  const chat = await rejoined.receive();
  assert.equal(chat.id, room.self);
  assert.equal(chat.text.length, 160);
  assert.ok(chat.text.startsWith('<雪友>'));
  for (const other of clients.filter(client => client !== rejoined)) assert.deepEqual(await other.receive(), chat);
  visitor.send({ type: 'ping', at: 100 });
  const pong = await visitor.receive();
  assert.equal(pong.type, 'pong');
  assert.equal(pong.at, 100);
  assert.ok(Math.abs(pong.now - Date.now()) < 1500);

  rejoined.send({ type: 'start' });
  assert.deepEqual(await rejoined.receive(), { type: 'error', code: 'notHost' });
  guest.send({ type: 'start' });
  assert.deepEqual(await guest.receive(), { type: 'error', code: 'needReady' });

  async function ready(activeClients) {
    let count = 0;
    for (const client of activeClients) {
      client.send({ type: 'ready', ready: true });
      count++;
      for (const other of activeClients) {
        const update = await other.receive();
        assert.equal(update.type, 'room');
        assert.equal(update.members.filter(member => member.ready).length, count);
      }
    }
  }

  async function start(activeClients) {
    guest.send({ type: 'start' });
    const clock = await guest.receive();
    assert.equal(clock.type, 'start');
    assert.ok(clock.at > Date.now());
    for (const other of activeClients.slice(1)) assert.deepEqual(await other.receive(), clock);
    return clock;
  }

  await ready(clients);
  await start(clients);
  await clients.pop().close();
  for (const client of clients) {
    assert.deepEqual(await client.receive(), { type: 'cancel' });
    const reset = await client.receive();
    assert.equal(reset.members.length, 3);
    assert.equal(reset.startsAt, 0);
    assert.ok(reset.members.every(member => !member.ready && !member.playing));
  }

  await ready(clients);
  const clock = await start(clients);
  const late = await open({ type: 'join', code: room.code });
  assert.deepEqual(await late.receive(), { type: 'error', code: 'roomStarted' });
  await late.close();
  await delay(Math.max(0, clock.at - Date.now() + 20));

  const position = [0.5, 120, -72];
  const sample = { type: 'pose', id: viaInvite.self, time: 500, position, yaw: 0, lean: 20, normal: [0, 0.8, 0.6],
    animation: [0, 0.5, 1, 0, -0.2], jet: 2 };
  for (const time of [500, 550, 600]) rejoined.send({ ...sample, time });
  for (const time of [500, 550, 600]) {
    const pose = await guest.receive();
    assert.deepEqual(pose, { type: 'pose', id: room.self, time, position, yaw: 0, lean: 1.5, normal: [0, 0.8, 0.6],
      animation: [0, 0.5, 1, 0, -0.2], jet: 1 });
    assert.deepEqual(await clients[2].receive(), pose);
  }
  rejoined.send({ ...sample, time: 550 });
  for (const client of [rejoined, visitor]) {
    client.send({ type: 'ping', at: 200 });
    assert.equal((await client.receive()).type, 'pong');
  }

  guest.send({ type: 'finish' });
  for (const client of clients) {
    const update = await client.receive();
    assert.equal(update.type, 'room');
    assert.equal(update.startsAt, clock.at);
    assert.equal(update.members.find(member => member.id === viaInvite.self).playing, false);
    assert.equal(update.members.filter(member => member.playing).length, 2);
  }
  rejoined.send({ ...sample, time: 650 });
  assert.equal((await clients[2].receive()).time, 650);
  guest.send({ type: 'ping', at: 300 });
  assert.equal((await guest.receive()).type, 'pong', 'a skier back in the room receives no pose traffic');

  await clients.pop().close();
  for (const client of clients) {
    const update = await client.receive();
    assert.equal(update.members.length, 2);
    assert.equal(update.startsAt, clock.at);
  }
  rejoined.send({ type: 'finish' });
  for (const client of clients) {
    const update = await client.receive();
    assert.equal(update.startsAt, 0);
    assert.ok(update.members.every(member => !member.ready && !member.playing));
  }
  await ready(clients);
  await start(clients);
});

test('the last departure restarts the five-minute room retention window', async () => {
  const { Room, newRoomState } = await import('../cloud/room.mjs');
  const now = Date.now();
  const room = new Room('AB23', newRoomState('beginner', now, webcrypto), { random: webcrypto });
  const peer = { send() {} };
  assert.equal(room.enter(peer, {}, now), null);
  const departedAt = now + 2 * 60 * 60 * 1000;
  assert.equal(room.disconnect(peer, departedAt), true);
  const expiresAt = departedAt + 5 * 60 * 1000;
  assert.equal(room.expired(expiresAt - 1), false);
  assert.equal(room.expired(expiresAt), true);
  assert.equal(room.enter({ send() {} }, {}, expiresAt), 'roomMissing');
});

test('peer playback keeps moving between bursts and limits prediction during an outage', () => {
  let now = 0;
  const positions = [], jets = [];
  const mount = {};
  const context = vm.createContext({
    performance: { now: () => now },
    document: { createElement: () => ({ style: { setProperty() {} } }), getElementById: () => ({ append() {} }) },
    Outfit: { uniformsFor() {}, colors: { coat: [{ hex: '#fff' }] } },
    Game: { root: { pos: [0, 0, 0] } }, Course: { multiplayer: true }, Sky: {}, I18N: { en: () => false },
    Multiplayer: { running: () => true }, Skier: { drawPeer(slot, position, yaw, pose, normal, outfit, shadow, sky, boosting) {
      positions.push(-position[2]);
      return boosting ? mount : undefined;
    } },
    ExpeditionScene: { drawPackJet(anchor, strength) { assert.equal(anchor, mount); jets.push(strength); } },
  });
  const source = ['00_util', '19g_multiplayer_run'].map(name => readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8')).join('\n');
  vm.runInContext(source + '\nObject.assign(this, { run: MultiplayerRun, vp: m4.perspective(1.3, 2, 0.1, 300) });', context);
  const { run, vp } = context;
  const render = { vp, origin: [0, 0, 0], cam: { pos: [0, 0, 0], fwd: [0, 0, -1], right: [1, 0, 0] } };
  run.roster([{ id: 'skier', slot: 1, playing: true, outfit: { coat: 0 } }], 'self');

  const sent = Array.from({ length: 38 }, (_, index) => index * 50).filter(time => time !== 500);
  let next = 0, lastArrival = 0;
  const jitter = [38, 42, 125, 91, 45, 39, 92, 62];
  for (let frame = 0; frame <= 155; frame++) {
    now = frame * 1000 / 60;
    while (next < sent.length && Math.max(lastArrival, sent[next] + jitter[next % jitter.length]) <= now) {
      const time = sent[next];
      lastArrival = Math.max(lastArrival, time + jitter[next++ % jitter.length]);
      run.pose({ id: 'skier', time: 5000 + time, position: [1, 0, -5 - time * 0.03],
        yaw: 0, lean: 0, normal: [0, 1, 0], animation: [0, 0.3, 0, 0, 0], jet: time >= 300 && time <= 600 ? 1 : 0 });
    }
    run.draw(render);
    run.drawJets();
  }

  // At 108 km/h a 60 Hz frame covers half a metre. A stalled or jumping peer breaks this bound.
  const steady = positions.slice(15, 106);
  assert.equal(steady.length, 91);
  for (let frame = 1; frame < steady.length; frame++) {
    const distance = steady[frame] - steady[frame - 1];
    assert(distance > 0.2 && distance < 0.9, `peer moved ${distance} m in frame ${frame}`);
  }
  assert(jets.length > 10 && jets.includes(1), 'jet strength reaches the rendered teammate');
  assert.deepEqual(positions.slice(-10), Array(10).fill(5 + (1850 + 130) * 0.03));
});
