// Run the actual fixed-step physics without graphics, audio or a device-specific frame rate.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceFiles = ['00_util', '00b_variants', '02b_expedition', '03_course', '05a_world_clock', '06_sdfmesh', '06b_mocapdata', '06c_mocap',
  '06d_adventure_run', '06e_animal_navigation', '06f_chase', '06g_bear_capture', '07_game', '07b_views', '08k_bear', '08l_bear_motion', '90_render'];
const source = sourceFiles.map(name => fs.readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8')).join('\n');
const ctx = vm.createContext({ performance, Par: { jobs: {} }, GLOBALS_SIZE: 0, CAM_NEAR: 0.25, CAM_FAR: 8000, addEventListener() {} });
vm.runInContext(source + '\nthis.modules = { m4, Course, Expedition, Game, AdventureRun, AnimalNavigation, ChaseRun, BearCapture, BearModel, BearMotion, Input, WorldClock, Render };', ctx);
const { m4, Course, Expedition, Game, AdventureRun, AnimalNavigation, ChaseRun, BearCapture, BearModel, BearMotion, Input, WorldClock, Render } = ctx.modules;
Render.W = 1280;
Render.H = 720;
const player = Game.s, action = AdventureRun.state, dt = 1 / 120;

function step(steer = 0) {
  Game.t += dt;
  Game.step(dt, steer);
}
function start(s) {
  Input.keys = {};
  Input.btn.rescue = false;
  Game.events.length = 0;
  Game.reset(s);
  Game.start();
}

Course.setSeed(Course.seed);
assert.equal(Course.expedition, false);
assert.equal(WorldClock.city, 'beijing');
const winter = Date.UTC(2026, 0, 20, 4), summer = Date.UTC(2026, 6, 20, 4);
const sampleTime = (city, date) => WorldClock.sample(city, date).minutes;
assert.deepEqual(Object.keys(WorldClock.cities).map(city => sampleTime(city, winter)), [720, 1380, 300, 240, 780]);
assert.deepEqual(Object.keys(WorldClock.cities).map(city => sampleTime(city, summer)), [720, 0, 360, 300, 780]);
assert(WorldClock.sample('beijing', winter).elevation > 0.15 && WorldClock.sample('newyork', winter).elevation < 0);
assert.notEqual(WorldClock.sample('paris', summer).elevation, WorldClock.sample('london', summer).elevation);
Course.setSeed(Expedition.seed);
assert(Course.expedition);
assert.equal(Course.segs.slice(0, 4).every(s => !!s.expedition), true);
const height = s => Course.height(0, -s, 0.5);
assert(Math.abs(height(24) - height(14)) < 3, 'the launch shelf is gentle');
assert(height(86) - height(112) > 24, 'the face is steep before the lip');
assert(height(113) - height(143) > 80, 'the lip has a substantial drop');

function descend(holdToOpen) {
  start();
  let held = 0, sawDanger = false, opened = false, landing = null;
  for (let i = 0; i < 45 * 120 && !landing && Game.mode === 'run'; i++) {
    const s = -player.p[2];
    const aim = (s > 301 && s < 321) || (s > 391 && s < 408) ? 6 : 0;
    const steer = Math.max(-0.64, Math.min(0.64, (aim - player.p[0]) * 0.10 - player.v[0] * 0.16));
    if (action.rescue === 'pending') { sawDanger = true; held += dt; }
    Input.keys.KeyE = action.rescue === 'pending' && (holdToOpen || held < 0.24);
    step(steer);
    if (action.rescue === 'open') opened = true;
    if (action.notice === 'safeLanding' || action.death) landing = { message: action.death?.reason || action.notice, distance: -player.p[2] };
  }
  assert(sawDanger);
  assert.equal(opened, holdToOpen);
  assert.equal(landing?.message, holdToOpen ? 'safeLanding' : 'hardLanding');
  assert.equal(Game.mode, holdToOpen ? 'run' : 'dying');
  assert.equal(Game.events.filter(event => event.type === 'death').length, holdToOpen ? 0 : 1);
  assert(landing.distance < Course.segs[1].s0, 'the rescue leaves both park jumps reachable');
}
descend(false);
descend(true);

function crossBlock(block, jump, detour = false) {
  start(block.s - 15);
  const x = detour ? Expedition.blockSurface(block).bounds[1] + 1.25 : block.x;
  player.p[0] = x;
  player.p[1] = Course.height(x, player.p[2], 0.5);
  const grade = Course.height(x, player.p[2] - 0.5, 0.5) - Course.height(x, player.p[2] + 0.5, 0.5);
  player.v = [0, 18 * grade, -18];
  if (jump) AdventureRun.request('boost');
  const end = -Expedition.blockSurface(block).bounds[2] + 1;
  for (let i = 0; i < 8 * 120 && -player.p[2] < end && Game.mode === 'run'; i++) {
    step(Math.max(-0.42, Math.min(0.42, (x - player.p[0]) * 0.11 - player.v[0] * 0.18)));
  }
  if (jump || detour) {
    assert.equal(Game.mode, 'run', 'jumping over or steering around a block leaves the skier alive');
    assert(-player.p[2] >= end);
  } else {
    assert.equal(action.death?.reason, 'blockHit');
    assert.equal(Game.events.filter(event => event.type === 'death').length, 1);
  }
}
for (const block of Course.segs[1].expedition.blocks) {
  crossBlock(block, false);
  crossBlock(block, true);
  crossBlock(block, false, true);
  for (const speed of [10, 50 / 3.6, 50.01 / 3.6]) {
    start(block.s);
    player.p = [block.x, Course.height(block.x, -block.s, 0.5), -block.s];
    player.v = [0, 0, -speed];
    AdventureRun.collide(player, ...player.p);
    assert(player.crash > 0, 'the skis touch the ice block');
    assert.equal(action.death?.reason, speed > 50 / 3.6 ? 'blockHit' : undefined);
  }
}

start(258);
for (let i = 0; i < 40; i++) Game.update(dt);
assert(player.contact && !player.air);
AdventureRun.request('spin');
Game.update(dt);
assert.equal(action.cooldowns.brake, 0, 'spin cannot be requested separately');
assert(player.contact);
AdventureRun.request('boost');
for (let i = 0; i < 15; i++) Game.update(dt);
assert(player.contact && action.windup > 0 && Game.pose.dp > 0, 'both poles drive during windup, before the skis leave the snow');
for (let i = 0; i < 50 && !(player.air && Game.flight.rem > 0.76 && player.e - player.leg > 0.55); i++) Game.update(dt);
assert(player.air && Game.flight.rem > 0.76 && action.cooldowns.boost > 0, 'a park jump has enough airtime for a full spin');
assert(action.jet > 0 && Game.events.some(event => event.type === 'boostJet'), 'takeoff creates a backpack exhaust burst');
AdventureRun.request('brake');
Game.update(dt);
assert.equal(action.cooldowns.brake, 8, 'air spin starts the shared brake cooldown');
assert.equal(Game.timeScale, 1, 'starting a manual spin restores normal playback speed');
for (let i = 0; i < 40; i++) Game.update(dt);
assert(player.air && AdventureRun.spinAngle() > Math.PI, 'the park jump turns as the skier descends');
for (let i = 0; i < 300 && (player.air || action.spin); i++) Game.update(dt);
assert(!action.spin && player.contact, 'a spin and its landing recovery leave the skier facing forward');
player.speed = 12;
const spinCooldown = action.cooldowns.brake;
AdventureRun.request('brake');
AdventureRun.before(player, dt, 0);
assert.equal(action.brake, 0, 'air spin blocks ground braking after landing');
assert(spinCooldown > 0 && action.cooldowns.brake < spinCooldown);

function drop(height, verticalSpeed, useSkill) {
  start(265);
  player.p[1] += height;
  player.v = [0, verticalSpeed, -6];
  Game.update(dt);
  assert(player.air);
  if (useSkill) AdventureRun.request('brake');
  const descent = [];
  let clock = 1, angle = 0;
  for (let i = 0; i < 600 && player.air; i++) {
    Game.update(i === 0 ? dt : dt * Game.timeScale);
    clock = Math.min(clock, Game.timeScale);
    if (player.air) angle = Math.max(angle, AdventureRun.spinAngle());
    descent.push([...player.p, ...player.v]);
  }
  assert(player.contact && !player.air);
  return { descent, clock, degrees: angle * 180 / Math.PI };
}
assert(drop(8, -0.15, false).clock < 0.95, 'a normal high jump uses the cinematic clock');
const originalSlowMo = Game.slowMo;
let lastAngle = 0;
for (const [height, speed, range] of [[0.28, -2.7, [90, 90]], [0.85, -2.7, [100, 150]], [1.5, -2.7, [190, 230]],
  [3, -2.7, [345, 390]], [5, -2.7, [490, 570]], [8, -0.15, [720, 720]]]) {
  Game.slowMo = 0;
  const normal = drop(height, speed, false);
  Game.slowMo = originalSlowMo;
  const spin = drop(height, speed, true);
  assert.deepEqual(spin.descent, normal.descent, 'the spin leaves gravity, the trajectory and the moment of contact unchanged');
  assert.equal(spin.clock, 1, 'a manual spin uses real-time playback for the whole descent');
  assert(spin.degrees >= range[0] && spin.degrees <= range[1] && spin.degrees > lastAngle, 'clearance yields a continuous angle up to two full turns');
  if (height < 8) {
    assert(action.spin?.recovering, 'a partial turn starts a landing recovery');
    const landing = Math.abs(Math.sin(AdventureRun.spinAngle() / 2));
    for (let i = 0; i < 20; i++) Game.update(dt);
    assert(action.spin && Math.abs(Math.sin(AdventureRun.spinAngle() / 2)) < landing, 'the skis turn toward the nearest forward stance');
    for (let i = 0; i < 120 && action.spin; i++) Game.update(dt);
  }
  assert(player.contact && !action.spin && AdventureRun.spinAngle() === 0);
  lastAngle = spin.degrees;
}
assert.equal(drop(0.12, -2.7, true).degrees, 0);
assert.equal(action.notice, 'shortSpin');
assert.equal(action.cooldowns.brake, 0, 'input at imminent touchdown does not spend the skill');

const [boostSkill, brakeSkill, thrustSkill] = AdventureRun.skills;
Course.setSeed(Course.mountains[0].seed);
assert.equal(drop(0.85, -2.7, true).clock, 1, 'the starter course shares the air spin');
try {
  ctx.Rings = { line: { id: 'race', st: 'count' }, iceBlocks: () => [] };
  start(265);
  assert(AdventureRun.skillAvailable(brakeSkill));
  assert(!AdventureRun.skillAvailable(boostSkill) && AdventureRun.skillAvailable(thrustSkill));
  assert.equal(drop(0.85, -2.7, true).degrees, 0, 'the race countdown locks the spin');
  ctx.Rings.line.st = 'go';
  assert(drop(0.85, -2.7, true).degrees >= 90, 'a timed race uses the same airborne skill once it starts');
  start(25);
  player.speed = 12;
  AdventureRun.request('brake');
  AdventureRun.before(player, dt, 0);
  assert(action.brake > 0 && action.cooldowns.brake === 8, 'the same race button brakes on snow');
} finally {
  delete ctx.Rings;
}
Course.setSeed(Expedition.seed);

function braking(use) {
  start(25);
  player.v = [0, -2, -14];
  if (use) AdventureRun.request('brake');
  for (let i = 0; i < 81; i++) step();
  return Math.hypot(...player.v);
}
const natural = braking(false), braked = braking(true);
assert(braked < natural * 0.7, 'Power Brake quickly scrubs speed');
assert(action.cooldowns.brake > 7);
const cooldown = action.cooldowns.brake;
AdventureRun.request('brake');
step();
assert(action.cooldowns.brake < cooldown, 'a repeated input cannot restart an active cooldown');
assert(AdventureRun.skillStatus(brakeSkill, player).blocked);
player.p[1] += 3;
player.air = true; player.contact = false;
player.v[1] = -2;
action.rescue = 'pending';
assert(AdventureRun.skillStatus(brakeSkill, player).blocked, 'ground braking blocks the air spin during the shared cooldown');
AdventureRun.request('brake');
AdventureRun.before(player, dt, -1);
assert.equal(action.spin, null);
action.cooldowns.brake = dt;
AdventureRun.request('brake');
AdventureRun.before(player, dt, -1);
assert.equal(action.spin?.direction, -1);
assert.equal(action.cooldowns.brake, 8, 'air spin can start during a rescue warning after the cooldown expires');
start();
assert.deepEqual(Object.values(action.cooldowns), [0, 0, 0]);
assert.equal(action.rescue, '');
assert.equal(action.death, null);

function jetRun(activate) {
  start(25);
  player.v = [0, -2.2, -12];
  if (activate) AdventureRun.request('thrust');
  step();
  if (activate) {
    assert.equal(action.thrust, 4);
    assert.equal(action.cooldowns.thrust, 20);
    assert(AdventureRun.thrust() > 0);
  }
  for (let i = 0; i < 240; i++) step();
  const before = Game.runDistance;
  if (activate) AdventureRun.request('thrust');
  for (let i = 0; i < 240; i++) step();
  if (activate) {
    assert.equal(action.thrust, 0);
    assert(Math.abs(action.cooldowns.thrust - 16) < 1e-7, 'jet cooldown starts at activation and an early press does not restart it');
  }
  assert(Game.runDistance > before && before > 0);
  const speed = Math.hypot(...player.v);
  const distance = Game.runDistance;
  Game.mode = 'hold'; Game.update(1);
  assert.equal(Game.runDistance, distance, 'only physical travel adds to the odometer');
  start(50);
  assert.equal(Game.runDistance, 0);
  assert.equal(action.cooldowns.thrust, 0);
  return { speed, distance };
}
const glide = jetRun(false), powered = jetRun(true);
assert(powered.speed > glide.speed + 6 && powered.distance > glide.distance + 15, 'a sustained jet increases speed and distance');

function approachWall(cave, side, offset, altitude = 0, speed = 16) {
  const s = cave.start + (cave.end - cave.start) * 0.28, frame = Expedition.frame(cave, s);
  const x = frame.x + side * ((side < 0 ? frame.left : frame.right) + offset);
  start(s);
  player.p = [x, Course.height(x, -s, 0.5) + altitude, -s];
  player.v = [side * speed * 0.8, 0, -speed * 0.6];
  step();
}
const tunnel = Course.segs[2].expedition.cave;
const snaking = Course.segs[3].expedition.cave;
for (const cave of [tunnel, snaking]) {
  for (const side of [-1, 1]) {
    approachWall(cave, side, -0.51);
    assert.equal(action.death?.reason, 'wallHit');
    assert.equal(action.death.side, -side, 'the skier falls toward the middle of the cave');
    assert(player.crash > 0);
    assert.equal(Game.mode, 'dying');
    assert.equal(Game.events.filter(event => event.type === 'death').length, 1);
    approachWall(cave, side, -0.51, 0, 9);
    assert(player.crash > 0, 'a slower collision still rebounds from the wall');
    assert.equal(Game.mode, 'run');
  }
}
approachWall(tunnel, 1, 5);
assert.equal(Game.mode, 'run', 'skiing outside the cave does not hit its inner wall');
approachWall(tunnel, 1, -0.51, 25);
assert.equal(Game.mode, 'run', 'passing above the cave does not hit its inner wall');
const at = (cave, t) => cave.start + (cave.end - cave.start) * t;
assert(Expedition.center(tunnel, at(tunnel, 0.5)) > 5);
assert(Expedition.center(snaking, at(snaking, 0.25)) < -7 && Expedition.center(snaking, at(snaking, 0.75)) > 7);
const bend = at(snaking, 0.25), bendFrame = Expedition.frame(snaking, bend);
assert(Math.abs(Course.at(bend).cx - bendFrame.x) < 0.01, 'the snow surface follows the S bend');
const camera = [bendFrame.x - bendFrame.left - 2, bendFrame.y + 10, -bend];
start(bend);
AdventureRun.clampCamera(camera);
assert(Expedition.inside(bendFrame, camera[0]) && camera[1] < Expedition.roof(bendFrame, camera[0]), 'camera stays inside the shifted arch');

const caveIce = Course.segs[2].expedition.ice[0];
start(caveIce.s - 40);
const alignedX = Expedition.center(tunnel, caveIce.s) + caveIce.u;
player.p[0] = alignedX;
player.p[1] = Course.height(alignedX, player.p[2], 0.5);
player.v = [0, -2.5, -18];
const phases = new Set();
for (let i = 0; i < 4 * 120 && Game.mode === 'run'; i++) {
  const steer = Math.max(-0.7, Math.min(0.7, (alignedX - player.p[0]) * 0.16 - player.v[0] * 0.24));
  step(steer);
  phases.add(action.ice.find(ice => ice.s === caveIce.s).phase);
}
assert(phases.has('warning') && phases.has('falling'));
assert.equal(action.death?.reason, 'iceHit', 'staying under the falling icicle ends the run');

function generated(layout) {
  Course.setSeed(Expedition.seed, layout);
  const later = Course.segs.slice(4, 12).map(seg => seg.expedition);
  assert(later.filter(section => section.cave).length >= 2 && later.filter(section => section.jumps).length >= 2);
  assert(later.filter(section => section.blocks?.length).length >= 4, 'ice blocks keep appearing after the authored sections');
  assert.equal(new Set(later.flatMap(section => (section.blocks || []).map(block => block.shape))).size, 3);
  return JSON.stringify(later);
}
const firstLayout = generated(2271);
assert.equal(generated(2271), firstLayout, 'the same layout seed regenerates the same sections');
assert.notEqual(generated(2272), firstLayout, 'a new run seed changes the later sections');
const lateBlock = Course.segs.slice(4).find(seg => !seg.expedition.cave && seg.expedition.blocks?.length).expedition.blocks[1];
crossBlock(lateBlock, false);
crossBlock(lateBlock, false, true);
const types = new Map();
for (const seg of Course.segs.slice(4)) for (const jump of seg.expedition.jumps || []) {
  types.set(Expedition.highJump(jump), jump);
}
assert(types.has(true) && types.has(false));
for (const [high, jump] of types) {
  const startS = jump.s - 20;
  start(startS);
  player.p = [jump.u, Course.height(jump.u, -startS, 0.5), -startS];
  player.v = [0, -5, -26];
  let tookOff = false, pending = false;
  for (let i = 0; i < 8 * 120 && -player.p[2] < jump.s + jump.len + 36 && Game.mode === 'run'; i++) {
    const steer = Math.max(-0.42, Math.min(0.42, (jump.u - player.p[0]) * 0.11 - player.v[0] * 0.21));
    step(steer);
    if (player.air && action.jet) tookOff = true;
    if (action.rescue === 'pending') { pending = true; Input.keys.KeyE = true; }
  }
  assert(tookOff, 'the generated ramp gives airtime');
  assert.equal(pending, high, 'only the tall ramp can trigger rescue');
  if (high) assert.equal(action.notice, 'safeLanding', 'the tall ramp gives time to deploy the canopy');
  assert.equal(Game.mode, 'run');
}

Course.setSeed(Course.mountains[0].seed);
const { nearTree, treesInBounds } = Course;
let obstacle;
Course.treesInBounds = (left, right, near, far, visit) => {
  if (obstacle.x >= left && obstacle.x <= right && obstacle.z >= near && obstacle.z <= far) visit(obstacle);
};
Course.nearTree = (x, z, out) => {
  Object.assign(out, obstacle, { ok: true, d: Math.hypot(x - obstacle.x, z - obstacle.z) });
  return out;
};
function skiIntoTree(s, speed, offset = 0, altitude = 0) {
  start(s);
  const z = -s, x = Course.at(s).cx;
  obstacle = { x: x + offset, z: z - 0.48, h: 10, r: 1.5 };
  player.p = [x, Course.height(x, z, 0.5) + altitude, z];
  player.v = [0, 0, -speed];
  step();
}
try {
  skiIntoTree(24, 33, 0.44);
  assert(Game.events.some(event => event.type === 'brush'));
  assert.equal(action.death, null, 'branches do not count as trunk impacts');
  skiIntoTree(24, 33, 0, 14);
  assert.equal(action.death, null, 'clearing the treetop does not count as a trunk impact');
  skiIntoTree(24, 27);
  assert(player.crash > 0);
  assert.equal(action.death, null, 'a trunk collision below 100 km/h slows the skier');
  ctx.Rings = { line: { id: 'a', st: 'go' }, iceBlocks: () => [] };
  skiIntoTree(24, 29);
  assert.equal(action.death?.reason, 'treeHit');
  assert.equal(Game.mode, 'dying');
  const stopped = player.p.slice();
  Game.update(1 / 15);
  assert.deepEqual(player.p, stopped, 'the skier stops advancing once the run ends');
  assert.equal(Game.timeScale, 0.26);
} finally {
  delete ctx.Rings;
  Course.nearTree = nearTree;
  Course.treesInBounds = treesInBounds;
}
start();
assert.equal(action.death, null);
assert.equal(Game.timeScale, 1);
assert.equal(Game.mode, 'run');
console.log('City time and daylight, route generation, ramp rescue, terrain collisions, jet boost, distance and 90°–720° air spins passed');

Course.setSeed(Expedition.seed, 2272);
ChaseRun.select(true);
const chase = ChaseRun.state;
descend(true);
assert(ChaseRun.visible() && chase.gap >= 8, 'the pursuit gives the skier time to use the required parachute');
assert(Math.abs(chase.pos[1] - Course.height(chase.pos[0], chase.pos[2], 0.5)) < 1e-6, 'the bear runs down the rescue slope on the snow');

// At gallop speed the forepaws alternate between planting and tucking on the actual descent.
const inclineZ = -128, incline = Course.normal(1.5, inclineZ, 0.85);
const gait = { ...chase, pos: [1.5, Course.height(1.5, inclineZ, 0.5), inclineZ], yaw: 0,
  pitch: Math.atan2(incline[2], incline[1]), lean: 0, look: 0, strideSpeed: 16 };
const sole = [-BearModel.fore.ankle[0], 0, BearModel.fore.ankle[2] - 0.04];
const clearances = [];
for (let i = 0; i < 60; i++) {
  gait.stride = i / 60;
  const pose = BearMotion.solve(gait, [0, 0, 0], 0);
  assert(Object.values(pose).every(matrix => matrix.every(Number.isFinite)));
  const point = m4.tp(pose.world, m4.tp(pose.foreLPaw, sole));
  clearances.push(point[1] - Course.height(point[0], point[2], 0.5));
}
assert(Math.min(...clearances) < 0.12 && Math.min(...clearances) >= -0.06 && Math.max(...clearances) > 0.3);

Game.setView('left', true);
start();
Game.update(dt);
assert.equal(Game.view, 'chase', 'a new pursuit starts directly behind the skier');
const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
const bearDepth = () => dot(Render.cam.fwd, chase.pos.map((value, i) => value - Render.cam.pos[i]));
assert(bearDepth() < -2, 'the bear starts behind the unrotated rear camera');
Game.look.ty = Math.PI;
Game.look.hold = true;
for (let i = 0; i < 100; i++) Game.update(dt);
assert(bearDepth() > 8, 'rotating the rear camera looks back toward the same running bear');
assert.equal(Game.view, 'chase');
const beforeChute = Render.cam.fwd.slice();
action.rescue = 'open';
action.canopy = 1;
Game.viewCam(dt, Game.cam, Game.cam.pos, Game.cam.fwd);
assert(dot(beforeChute, Render.cam.fwd) > 0.70, 'opening the canopy keeps the manual look direction');
assert(bearDepth() > 8 && ChaseRun.visible(), 'the bear is still behind the player during canopy orbit');
Game.look.hold = false;

start(1460);
let backedAway = false;
for (let i = 0; i < 12 * 120 && Game.mode === 'run'; i++) {
  const bearZ = chase.pos[2];
  Game.update(dt);
  backedAway ||= player.v[2] > 0.2 && chase.pos[2] > bearZ;
  assert(chase.pos[2] > player.p[2] && bearDepth() < 0, 'the unrotated camera stays ahead of the bear through an uphill skid');
  assert(chase.speed <= ChaseRun.speedLimit(chase.time) + 1e-7, 'backing uphill respects the pursuit speed limit');
}
assert(backedAway && Game.mode === 'run', 'the bear backs safely up the slope when the skier slides toward it');

start(195);
Game.setView('left', true);
Game.update(dt);
for (let i = 0; i < 220 && Game.mode === 'run'; i++) {
  const lastDirection = Render.cam.fwd.slice();
  Game.update(dt);
  assert.equal(Game.view, 'left');
  assert(Render.cam.pos[0] < Game.root.pos[0] - 3 && dot(Render.cam.fwd, lastDirection) > 0.97,
    'skiing in the left view does not cause a cut or move the lens to the opposite side');
}
const caveLens = [bendFrame.x - bendFrame.left - 3, bendFrame.y + 10, -bend];
player.p = [bendFrame.x, bendFrame.y + 0.5, -bend];
Render.setCamera(caveLens, [caveLens[0], caveLens[1], caveLens[2] - 1], [0, 1, 0], 1, 0, true);
assert(Expedition.inside(bendFrame, Render.cam.pos[0]) && Render.cam.fwd[2] < -0.999,
  'cave lens clearance does not rotate a selected view');
for (const [skill, seconds, airborne = false] of [['boost', 30], ['brake', 40], ['brake', 40, true], ['thrust', 100]]) {
  start(205);
  player.speed = 12;
  player.air = airborne; player.contact = !airborne;
  if (player.air) {
    player.p[1] += 3;
    player.v[1] = -2;
    player.v[2] = -6;
  }
  AdventureRun.request(skill);
  AdventureRun.before(player, dt, 0);
  assert.equal(action.cooldowns[skill], seconds);
}
start();
const firstRing = chase.rings[0];
assert(firstRing.hint && firstRing.s - 14 >= 36 && firstRing.s - 14 <= 45);
// Use the normal skiing step to cross the first ring with all three skills cooling down.
for (const id of Object.keys(action.cooldowns)) action.cooldowns[id] = 90;
for (let i = 0; i < 15 * 120 && -player.p[2] < firstRing.s + 2 && Game.mode === 'run'; i++) {
  const steer = Math.max(-0.5, Math.min(0.5, (firstRing.x - player.p[0]) * 0.13 - player.v[0] * 0.18));
  step(steer);
}
assert.equal(Game.mode, 'run');
assert(firstRing.pass >= 0, 'the skier passed through the first ring');
assert.equal(Game.events.filter(event => event.type === 'goldRing').length, 1);
assert.deepEqual(Object.values(action.cooldowns), [0, 0, 0]);
const before = [firstRing.x - firstRing.fx, firstRing.y - 0.82, -firstRing.s - firstRing.fz];
player.p = [firstRing.x + firstRing.fx, before[1], -firstRing.s + firstRing.fz];
action.cooldowns.thrust = 8;
ChaseRun.step(player, dt, ...before);
assert.equal(action.cooldowns.thrust, 8, 'a collected ring does not reward a second crossing');

start(195);
let warned = false;
for (let i = 0; i < 9 * 120 && Game.mode === 'run'; i++) {
  player.v[0] = player.v[2] = 0;
  step();
  warned ||= chase.danger && Game.mode === 'run';
}
assert(warned && Game.events.some(event => event.type === 'bearRoar'));
assert.equal(action.death?.reason, 'bearCatch');
assert.equal(Game.events.filter(event => event.type === 'death').length, 1);
const { capture, duration } = action.death;
assert(capture && BearCapture.landAt < BearCapture.farewellAt && BearCapture.farewellAt < duration);
assert.equal(Game.events.find(event => event.type === 'death').delay, BearCapture.strikeAt);
const stopped = player.p.slice();
Game.setView('fp', true);
for (const [w, h] of [[1280, 720], [852, 393], [393, 852]]) {
  Render.W = w; Render.H = h;
  for (const time of [0, 0.28, 0.55, BearCapture.strikeAt - 0.09, BearCapture.strikeAt, BearCapture.landAt, BearCapture.farewellAt, duration]) {
    action.death.time = time;
    Game.update(dt);
    assert.deepEqual(player.p, stopped, 'the fall is staged after the ski physics have stopped');
    assert.equal(Game.view, 'fp', 'the cutaway preserves the selected gameplay camera');
    assert.equal(Render.cam.near, 0.25, 'the cutaway uses an external near plane');
    const bear = BearCapture.bearAt(capture, time);
    const model = BearMotion.solve(bear, [0, 0, 0], bear.mouth);
    const world = (bone, p) => m4.tp(model.world, m4.tp(model[bone], p));
    const muzzle = world('head', [0, 1.19, -1.78]);
    const points = [muzzle, world('head', [0.29, 1.73, -1.07]), world('hips', [0, 1.08, 1.43]), Game.root.pos];
    for (const [id, side] of [['foreL', -1], ['foreR', 1], ['hindL', -1], ['hindR', 1]]) {
      const [x, , z] = (id.startsWith('fore') ? BearModel.fore : BearModel.hind).ankle;
      points.push(world(id + 'Paw', [side * x, 0, z - 0.13]));
    }
    const tan = Math.tan(Render.cam.fovY / 2);
    for (const p of points) {
      const rel = p.map((v, i) => v - Render.cam.pos[i]);
      const depth = dot(rel, Render.cam.fwd);
      assert(depth > 1 && Math.abs(dot(rel, Render.cam.right)) < 0.95 * depth * tan * w / h &&
        Math.abs(dot(rel, Render.cam.up)) < 0.95 * depth * tan, 'the whole bear stays inside the cinematic shot');
    }
    const separation = Game.root.pos.map((v, i) => v - muzzle[i]);
    const clearance = dot(separation, capture.direction);
    assert(clearance > 0.22, `the muzzle stays on the bear side of the skier (${clearance.toFixed(3)} m at ${time} s)`);
    if (time === 0.55) assert(bear.rise > 0.4 && bear.reach > 0.6, 'the bear leaves the snow with its paws out in front');
    if (time === BearCapture.strikeAt) {
      const [x, , z] = BearModel.fore.ankle;
      const paw = world('foreRPaw', [x, 0.10, z - 0.19]);
      const gap = Math.hypot(...paw.map((v, i) => v - bear.pawTarget[i]));
      assert(gap < 0.32, `the lead paw reaches the skier's back ski (${gap.toFixed(3)} m away)`);
    }
    if (time === duration) assert(bear.rise === 0 && dot(Game.root.nrm, capture.direction) > 0.8, 'the bear lands as the skier falls away');
  }
}
Game.mode = 'dead';
assert(ChaseRun.visible(), 'the bear stays in the last shot behind the results');
Render.W = 1280; Render.H = 720;

function detour(offset) {
  const entry = 716, pace = 14, road = {};
  start(entry);
  for (let i = 1; i <= 28 * 120 && Game.mode === 'run'; i++) {
    const t = i * dt, s = entry + pace * t, ramp = Math.max(0, Math.min(1, (t - 8) / 5));
    const x = Course.at(s, road).cx + offset * ramp * ramp * (3 - 2 * ramp);
    const previous = player.p;
    player.p = [x, Course.height(x, -s, 0.5), -s]; player.v = [(x - previous[0]) / dt, 0, -pace];
    ChaseRun.step(player, dt, ...previous);
  }
  return action.death?.reason;
}
assert.equal(detour(6), undefined, 'a shorter detour leaves the skier time to escape');
assert.equal(detour(18), 'bearCatch', 'the bear can catch up on a prolonged wide detour');

function checkPursuitRoute(layout, end = 1250) {
  Course.setSeed(Expedition.seed, layout);
  start(215);
  const road = {}, seconds = 28 + (end - 215) / 15.5;
  let maxSpeed = 0, earlySpeed = 0;
  for (let i = 1; i <= seconds * 60 && -chase.pos[2] < end; i++) {
    const tick = 1 / 60, s = 215 + 15.5 * i * tick, x = Course.at(s, road).cx;
    const previous = player.p;
    player.p = [x, Course.height(x, -s, 0.5) + 16, -s]; player.v = [0, 0, -15.5];
    ChaseRun.step(player, tick, ...previous);
    const [bx, by, bz] = chase.pos, bs = -bz;
    assert(chase.speed <= ChaseRun.speedLimit(chase.time) + 1e-7 && bs < s, 'the bear keeps its pace cap and stays behind');
    if (chase.time <= 2) earlySpeed = Math.max(earlySpeed, chase.speed);
    maxSpeed = Math.max(maxSpeed, chase.speed);
    assert.equal(by, Course.height(bx, bz, 0.5), 'terrain contact follows the running route');
    const stage = Course.segAt(bs).expedition;
    for (const jump of stage.jumps || []) {
      if (bs >= jump.s && bs <= jump.s + jump.len) {
        assert(Math.abs(bx - Course.at(bs, road).cx - jump.u) > jump.wid / 2 + 3.3, 'the bear runs around the jump footprint');
      }
    }
    for (const block of stage.blocks || []) {
      const [left, right, far, near] = Expedition.blockSurface(block).bounds;
      assert(bz < far || bz > near || bx < left - 1.5 || bx > right + 1.5, 'the bear clears the drawn ice block');
    }
    if (stage.cave && bs >= stage.cave.start && bs <= stage.cave.end) {
      const frame = Expedition.frame(stage.cave, bs);
      assert(Expedition.inside(frame, bx) && Expedition.roof(frame, bx) > by + 1.9, 'the bear clears the cave arch');
      for (const ice of stage.ice) {
        if (Math.abs(bs - ice.s) < ice.radius + 1) {
          assert(Math.abs(bx - Expedition.center(stage.cave, ice.s) - ice.u) > ice.radius + 1, 'the bear clears the falling ice corridor');
        }
      }
    }
  }
  assert(-chase.pos[2] >= end, 'the bear completes both caves and the next generated sections without stalling');
  assert(earlySpeed < 5 && maxSpeed > 19.5, 'the opening acceleration reaches the tuned top pace gradually');
}
for (const layout of [8, 2272]) checkPursuitRoute(layout);
checkPursuitRoute(0xffffffff, 1550);

function pursueIntoForest(dense) {
  Course.setSeed(Expedition.seed, 2272);
  const entry = 200, tick = 1 / 60, road = {};
  const treesInBounds = Course.treesInBounds;
  if (dense) {
    // A row of low spruce with no bear-sized openings forces a wait at the forest edge.
    Course.treesInBounds = (left, right, near, far, visit) => {
      for (let s = entry - 24; s <= entry + 180; s += 4) {
        const x = Course.at(s, road).cx + 33.2;
        if (x >= left && x <= right && -s >= near && -s <= far) visit({ x, z: -s, h: 12, r: 2 });
      }
    };
  }
  try {
    start(entry);
    let edgeReach = -Infinity, waited = 0, resumed = 0;
    for (let i = 1; i <= 17 * 60; i++) {
      const time = i * tick, s = entry + 9 * (Math.min(8, time) + Math.max(0, time - 13));
      const { cx, hw } = Course.at(s, road);
      const u = Math.min(1, time / 5), v = Math.max(0, Math.min(1, (time - 13) / 3));
      const x = cx + (hw + 20) * u * u * (3 - 2 * u) * (1 - v * v * (3 - 2 * v));
      const previous = player.p;
      player.p = [x, Course.height(x, -s, 0.5) + 15, -s];
      player.v = [(x - previous[0]) / tick, 0, (-s - previous[2]) / tick];
      ChaseRun.step(player, tick, ...previous);
      const [bx, , bz] = chase.pos;
      const bearRoad = Course.at(-bz, road);
      if (time < 13) edgeReach = Math.max(edgeReach, bx - bearRoad.cx - bearRoad.hw);
      if (time > 11 && time < 13 && chase.speed < 0.5) waited += tick;
      if (time > 13 && time < 14.5) resumed = Math.max(resumed, chase.speed);
      Course.treesInBounds(bx - 6, bx + 6, bz - 6, bz + 6, tree => {
        assert(Math.hypot(bx - tree.x, bz - tree.z) >= tree.r + 2.02 - 1e-6, 'the bear clears the low branches');
      });
      assert(bz > player.p[2] && chase.speed <= ChaseRun.speedLimit(chase.time) + 1e-7);
    }
    if (dense) assert(edgeReach > -2 && edgeReach < 3, 'the bear waits at the edge of an impassable stand');
    else assert(edgeReach > 10, 'the bear can leave the piste and take a gap into the woods');
    assert(waited > 1.4 && resumed > 7, 'the bear waits without pacing and resumes pursuit when the skier returns');
    assert(Math.abs(chase.pos[0] - Course.at(-chase.pos[2], road).cx) < 14);
  } finally {
    Course.treesInBounds = treesInBounds;
  }
}
pursueIntoForest(false);
pursueIntoForest(true);

const nav = AnimalNavigation.create(0.86);
const mouth = Course.segs[2].expedition.cave.start;
let animal = AnimalNavigation.spawn(nav, 0, mouth - 15), movedSideways = false;
for (let i = 0; i < 140 && animal.s < mouth + 6; i++) {
  const next = AnimalNavigation.roam(nav, animal.x, animal.s, animal.x, animal.s + 0.3, 1 / 60);
  movedSideways ||= Math.abs(next.x - animal.x) > 0.05;
  animal = next;
  const cave = Expedition.caveAt(animal.s);
  if (cave) {
    const frame = Expedition.frame(cave, animal.s);
    assert(animal.x > frame.x + frame.right + frame.shell || animal.x < frame.x - frame.left - frame.shell);
  }
}
assert(movedSideways && animal.s >= mouth + 6, 'wildlife can go around a cave mouth without entering it');

for (const layout of [1, 8, 2271, 2272, 926533, 0xffffffff]) {
  Course.setSeed(Expedition.seed, layout);
  start();
  const positions = new Map(chase.rings.map(ring => [ring.id, ring.s]));
  for (let s = 24; s <= 4400; s += 12) {
    const prev = player.p;
    player.p = [0, Course.height(0, -s, 0.5) + 35, -s]; player.v = [0, 0, -24];
    ChaseRun.step(player, dt, ...prev);
    for (const ring of chase.rings) positions.set(ring.id, ring.s);
  }
  const distances = Array.from(positions.values());
  assert(distances.length > 25);
  for (let i = 1; i < distances.length; i++) {
    const gap = distances[i] - distances[i - 1];
    assert(gap >= ChaseRun.minSpacing && gap <= ChaseRun.maxSpacing, 'gold rings are spaced within the playable interval');
  }
}
ChaseRun.select(false);
start();
assert(!ChaseRun.visible() && chase.rings.length === 0);
console.log('Bear Chase: cameras, canopy orbit, uphill skid, gradual pace, downhill gait, forest pursuit, obstacle and wildlife clearance, rings and defeat passed');
