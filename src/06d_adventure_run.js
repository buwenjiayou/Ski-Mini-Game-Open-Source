// Mechanics advance with the same fixed steps as the skis. Rendering reads this state.
const AdventureRun = (() => {
  const thrustSkill = { id: 'thrust', key: '3', cooldown: 20, duration: 4, zh: '喷气加速', en: 'Jet Boost' };
  const skills = [
    { id: 'boost', key: '1', cooldown: 6, zh: '腾跃', en: 'Boost Jump' },
    { id: 'brake', key: '2', cooldown: 8, zh: '急刹', en: 'Power Brake' },
    thrustSkill,
  ];
  const holdTime = 0.55, brakeTime = 0.68, windupTime = 0.25, jetTime = 0.65, deathTime = 2.2;
  const minSpin = PI / 2, maxSpin = 2 * TAU, spinRate = TAU / 0.51;
  const spinRamp = 0.065, spinLead = 0.027, minSpinAir = 0.065;
  const maxSpinTime = maxSpin / spinRate + spinRamp;
  const cooldowns = { boost: 0, brake: 0, thrust: 0 };
  const cooldownIds = Object.keys(cooldowns);
  const state = { cooldowns, rescue: '', hold: 0, canopy: 0, spin: null, brake: 0, brakeSide: 1,
    notice: '', noticeTime: 0, ice: [], windup: 0, jet: 0, thrust: 0, death: null };
  const countdown = (seconds, dt) => seconds > dt + 1e-7 ? seconds - dt : 0;
  const requested = new Set();
  let launch = false, iceWindow = null, highFlight = false;
  const challenge = () => typeof Rings !== 'undefined' && !!Rings.line.id;
  const active = () => Expedition.available() && !(typeof XR !== 'undefined' && XR.active);
  const skillAvailable = skill => active() && (!challenge() || skill.id !== 'boost');
  const waitingForRace = () => challenge() && Rings.line.st !== 'go';
  const cooldownFor = skill => skill.cooldown * (ChaseRun.active() ? ChaseRun.cooldownMultiplier : 1);
  const clearCooldowns = () => { for (const id of cooldownIds) cooldowns[id] = 0; };
  const stopThrust = () => { state.thrust = 0; };

  function skillStatus(skill, S) {
    const action = skill.id === 'brake' && S.air ? 'spin' : skill.id;
    const seconds = cooldowns[skill.id];
    const rescueBlocks = !!state.rescue && (action !== 'spin' || state.rescue !== 'pending');
    return { action, seconds, blocked: seconds > 0 || rescueBlocks || waitingForRace() };
  }

  function reset() {
    Object.assign(state, { rescue: '', hold: 0, canopy: 0, spin: null, brake: 0, notice: '', noticeTime: 0,
      ice: [], windup: 0, jet: 0, thrust: 0, death: null });
    clearCooldowns();
    iceWindow = null; highFlight = launch = false;
    clearInput();
    if (Course.expedition) syncIce(-Game.s.p[2]);
  }
  function clearInput() { requested.clear(); state.hold = 0; }
  function request(id) {
    const skill = skills.find(skill => skill.id === id);
    if (skill && Game.mode === 'run' && skillAvailable(skill) && !waitingForRace()) requested.add(skill);
  }
  function tell(id, time = 1.8) { state.notice = id; state.noticeTime = time; }
  function before(S, dt, steering) {
    if (Game.mode !== 'run' || !active()) { requested.clear(); return; }
    for (const id of cooldownIds) cooldowns[id] = countdown(cooldowns[id], dt);
    state.noticeTime = Math.max(0, state.noticeTime - dt);
    state.jet = Math.max(0, state.jet - dt);
    state.thrust = countdown(state.thrust, dt);
    state.brake = Math.max(0, state.brake - dt);
    if (state.brake && !S.contact) state.brake = 0;
    updateSpin(S, dt);

    if (Course.expedition) {
      const s = -S.p[2], clearance = S.e - S.leg;
      if (!state.rescue && S.air && (highFlight && clearance > 1.7 || Expedition.summitDrop(s) && clearance > 2.4 && S.v[1] < -3.5)) {
        state.rescue = 'pending'; stopThrust(); Game.shake = Math.max(Game.shake, 0.10);
      }
      if (state.rescue === 'pending') {
        if (Input.keys.KeyE || Input.btn.rescue) state.hold += dt;
        else state.hold = 0;
        if (state.hold >= holdTime) {
          state.hold = holdTime; state.rescue = 'open'; recoverSpin();
          tell('chute', 2.4);
        }
      }
      state.canopy = damp(state.canopy, state.rescue === 'open' ? 1 : 0, 12, dt);
      syncIce(s);
      updateIce(S, dt);
    }

    if (state.windup > 0) {
      state.windup = Math.max(0, state.windup - dt);
      if (!S.contact || S.crash > 0.12) state.windup = 0;
      else if (state.windup === 0) launch = true;
    }
    for (const skill of requested) {
      const { action, blocked } = skillStatus(skill, S);
      if (!skillAvailable(skill) || blocked || state.spin || S.crash > 0.12) continue;
      if (action === 'boost') {
        if (!S.contact) { tell('ground'); continue; }
        S.jOn = false; S.jT = S.charge = 0; S.jLock = true;
        S.popT = -1; state.windup = windupTime;
      } else if (action === 'spin') {
        const air = Game.airTimeLeft(maxSpinTime + spinLead);
        if (air < minSpinAir) { tell('shortSpin'); continue; }
        const duration = Math.min(air - Math.min(spinLead, air * 0.18), maxSpinTime);
        const ramp = Math.min(spinRamp, duration * 0.25);
        const to = clamp(spinRate * (duration - ramp), minSpin, maxSpin);
        state.spin = { to, duration, ramp, t: 0, direction: steering < -0.12 ? -1 : 1, recovering: false };
      } else if (action === 'brake') {
        if (!S.contact || S.speed < 3) { tell('brakeGround'); continue; }
        state.brake = brakeTime;
        state.brakeSide = steering < -0.12 ? -1 : 1;
      } else {
        state.thrust = thrustSkill.duration;
        Game.events.push({ type: 'boostJet' });
      }
      cooldowns[skill.id] = cooldownFor(skill);
      tell(action, 0.85);
    }
    requested.clear();
  }
  function airborne(S, pushed) {
    if (!active() || challenge() || Game.mode !== 'run') return;
    const jump = Course.expedition && Expedition.jumpNear(-S.p[2], S.p[0]);
    highFlight = !!jump && Expedition.highJump(jump);
    if (pushed || jump || state.windup > 0) {
      state.jet = jetTime;
      Game.events.push({ type: 'boostJet' });
    }
    state.windup = 0;
  }
  function landed() {
    const saved = state.rescue === 'open';
    if (state.rescue === 'pending') fatal('hardLanding');
    else if (saved) tell('safeLanding', 2.1);
    recoverSpin();
    state.rescue = ''; state.hold = state.jet = 0;
    highFlight = false;
    return saved;
  }
  function fatal(reason, side = 1) {
    if (Game.mode !== 'run' || !active()) return;
    const capture = reason === 'bearCatch' ? ChaseRun.capture(Game.s) : null;
    Game.mode = 'dying'; Game.timeScale = 0.26;
    state.death = { reason, side, time: 0, capture, duration: capture ? BearCapture.duration : deathTime };
    Object.assign(state, { rescue: '', hold: 0, canopy: 0, spin: null, windup: 0, jet: 0, thrust: 0 });
    launch = false; clearInput();
    Game.events.push({ type: 'death', delay: capture ? BearCapture.strikeAt : 0 });
  }
  const windup = () => state.windup > 0 ? 1 - state.windup / windupTime : 0;
  const jet = () => smooth(0, 0.27, state.jet);
  const thrust = () => smooth(0, 0.23, state.thrust) * (0.42 + 0.58 * smooth(0, 0.21, thrustSkill.duration - state.thrust));
  const brakeGrip = () => state.brake > 0 ? Math.sin(PI * state.brake / brakeTime) ** 0.55 : 0;
  function takeoff(S) {
    if (!launch) return;
    launch = false;
    S.lift = true;
    S.p[1] = Math.max(S.p[1], S.h + S.leg + 0.015);
    S.v[1] = Math.max(S.v[1], clamp(S.hdot + 9.4, 4.6, 10.5));
  }
  function steerInChute(S, dt, steering) {
    if (state.rescue !== 'open') return;
    if (Input.btn.chuteLeft || Input.btn.chuteRight) steering = Number(!!Input.btn.chuteRight) - Number(!!Input.btn.chuteLeft);
    S.v[0] = damp(S.v[0], 3.4 * steering, 2.2, dt);
    S.v[2] = damp(S.v[2], -5.7, 3.0, dt);
    S.v[1] = damp(S.v[1], -7.6, 8, dt);
  }
  function spinProgress(spin) {
    const { duration, ramp, t, to } = spin;
    if (spin.recovering) return lerp(spin.from, to, smooth(0, duration, t));
    if (t >= duration) return to;
    // Ease into a steady angular speed, then open up before the skis meet the snow.
    const travel = duration - ramp;
    if (t < ramp) return to * t * t / (2 * ramp * travel);
    const remaining = duration - t;
    if (remaining < ramp) return to * (1 - remaining * remaining / (2 * ramp * travel));
    return to * (t - 0.5 * ramp) / travel;
  }
  const spinAngle = () => state.spin ? state.spin.direction * spinProgress(state.spin) : 0;
  function recoverSpin() {
    const spin = state.spin;
    if (!spin || spin.recovering) return;
    const angle = spinProgress(spin);
    const forward = Math.round(angle / TAU) * TAU, delta = Math.abs(angle - forward);
    state.spin = delta < 1e-5 ? null : { from: angle, to: forward, duration: lerp(0.26, 0.68, delta / PI),
      t: 0, direction: spin.direction, recovering: true };
  }
  function updateSpin(S, dt) {
    const spin = state.spin;
    if (!spin) return;
    if (spin.recovering) {
      if (S.contact || state.rescue === 'open') spin.t += dt;
      if (spin.t >= spin.duration) state.spin = null;
      return;
    }
    spin.t = Math.min(spin.duration, spin.t + dt);
  }

  function syncIce(s) {
    const window = Math.floor(s / 64);
    if (window === iceWindow) return;
    iceWindow = window;
    const previous = new Map(state.ice.map(ice => [ice.s, ice]));
    state.ice = Expedition.nearby(s, 140, 180).flatMap(({ expedition }) => (expedition.ice || []).map(ice => {
      if (previous.has(ice.s)) return previous.get(ice.s);
      const cave = expedition.cave, frame = Expedition.frame(cave, ice.s), x = frame.x + ice.u;
      const ground = Course.height(x, -ice.s, 0.5), roof = Expedition.roof(frame, x);
      return { ...ice, x, cave, ground, roof, phase: 'hung', time: 0, fall: 0 };
    }));
  }
  function updateIce(S, dt) {
    const s = -S.p[2], speed = -S.v[2];
    for (const ice of state.ice) {
      if (ice.phase === 'hung') {
        const ahead = ice.s - s;
        const lead = 0.96 + Math.sqrt(Math.max(0, ice.roof - ice.length - ice.ground) / 8.75);
        if (speed > 2 && ahead <= Math.max(16, speed * lead) && ahead > 0) {
          const frame = Expedition.frame(ice.cave, Math.max(ice.cave.start, s));
          if (!Expedition.inside(frame, S.p[0])) continue;
          if (s >= ice.cave.start && S.p[1] - S.leg > Expedition.roof(frame, S.p[0], true)) continue;
          ice.phase = 'warning'; ice.time = 0;
        }
        continue;
      }
      ice.time += dt;
      if (ice.phase === 'warning' && ice.time >= 0.82) { ice.phase = 'falling'; ice.time = 0; }
      if (ice.phase === 'falling') {
        ice.fall = 0.5 * 17.5 * ice.time * ice.time;
        if (ice.roof - ice.length - ice.fall <= ice.ground) {
          ice.fall = Math.max(0, ice.roof - ice.length - ice.ground);
          ice.phase = 'broken'; ice.time = 0;
          Game.events.push({ type: 'iceFall', x: ice.x, z: -ice.s, y: ice.ground });
        }
      }
      if (ice.phase === 'broken' && ice.time > 3.3) ice.phase = 'gone';
    }
  }
  const iceFatalSpeed = 50 / 3.6;
  function iceImpact(S, reason, side, speed) {
    S.crash = 0.9;
    Game.shake = Math.max(Game.shake, 0.13);
    if (speed > iceFatalSpeed) fatal(reason, side);
  }
  const bootOffsets = [[0, 0], [-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25]];
  function touchesBlock(block, S, previousX, previousY, previousZ) {
    const [x, y, z] = S.p, reach = 1.28 * Math.hypot(block.halfWidth, block.depth) + 0.32;
    if (Math.min(x, previousX) > block.x + reach || Math.max(x, previousX) < block.x - reach ||
        Math.min(z, previousZ) > -block.s + reach || Math.max(z, previousZ) < -block.s - reach) return false;
    const surface = Expedition.blockSurface(block), [left, right, far, near] = surface.bounds;
    if (Math.min(x, previousX) > right + 0.25 || Math.max(x, previousX) < left - 0.25 ||
        Math.min(z, previousZ) > near + 0.25 || Math.max(z, previousZ) < far - 0.25) return false;
    // Sweep the boots over the same triangles that are drawn, including during a jump.
    const steps = Math.max(1, Math.ceil(Math.hypot(x - previousX, z - previousZ) / 0.22));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, px = lerp(previousX, x, t), pz = lerp(previousZ, z, t), py = lerp(previousY, y, t);
      if (py + 1.7 < surface.base) continue;
      for (const [dx, dz] of bootOffsets) {
        if (py - S.leg <= Expedition.blockTop(surface, px + dx, pz + dz) + 0.025) return true;
      }
    }
    return false;
  }
  function collide(S, previousX, previousY, previousZ) {
    const [x, y, z] = S.p, s = -z, cave = Expedition.caveAt(s);
    const speed = Math.hypot(...S.v);
    if (cave) {
      const frame = Expedition.frame(cave, s), prev = Expedition.frame(cave, Math.max(cave.start, -previousZ));
      if (Expedition.inside(prev, previousX) && previousY - S.leg < Expedition.roof(prev, previousX) + 0.1) {
        const side = x < frame.x ? -1 : 1, span = side < 0 ? frame.left : frame.right;
        const shoulder = x + side * 0.29;
        if (Math.abs(shoulder - frame.x) > span * 0.78 && y + 1.68 >= Expedition.roof(frame, shoulder)) {
          S.p[0] = previousX;
          if (S.v[0] * side > 0) S.v[0] *= -0.32;
          S.v[2] *= 0.84;
          iceImpact(S, 'wallHit', -side, speed);
          return;
        }
        const top = Expedition.roof(frame, x);
        if (y + 1.85 > top && y > previousY) {
          S.p[1] = Math.max(Course.height(x, z, 0.5), top - 1.85);
          if (S.v[1] > 0) S.v[1] *= -0.32;
          iceImpact(S, 'wallHit', -side, speed);
          return;
        }
      }
    }

    const segment = Course.segAt(s);
    const blocks = segment.expedition ? segment.expedition.blocks : challenge() && Rings.line.st === 'go' ? Rings.iceBlocks(segment) : null;
    for (const block of blocks || []) {
      if (!touchesBlock(block, S, previousX, previousY, previousZ)) continue;
      const side = x < block.x ? -1 : 1;
      if (S.crash <= 0.2 || speed > iceFatalSpeed) {
        Game.events.push({ type: 'iceFall', x, z, y: Math.max(y - S.leg, Course.height(x, z, 0.5)) });
      }
      if (speed <= iceFatalSpeed) {
        S.p[0] = previousX; S.p[1] = previousY; S.p[2] = previousZ;
        S.v[0] = -0.2 * S.v[0] + 0.8 * side; S.v[2] *= -0.2;
      }
      iceImpact(S, 'blockHit', side, speed);
      return;
    }
    for (const ice of state.ice) {
      if (ice.phase !== 'falling' && !(ice.phase === 'broken' && ice.time < 0.45)) continue;
      if (Math.abs(S.p[0] - ice.x) > ice.radius + 0.45 || Math.abs(s - ice.s) > ice.radius + 0.48 + Math.abs(z - previousZ) * 0.5) continue;
      if (ice.phase === 'falling' && (ice.roof - ice.length - ice.fall > y + 1.85 || ice.roof - ice.fall < y)) continue;
      if (ice.phase === 'broken' && y - S.leg > ice.ground + 0.5) continue;
      if (speed <= iceFatalSpeed) { S.v[0] *= 0.65; S.v[2] *= 0.65; }
      iceImpact(S, 'iceHit', x < ice.x ? -1 : 1, speed);
      return;
    }
  }
  function clampCamera(pos) {
    if (!Course.expedition) return;
    const s = -pos[2], cave = Expedition.caveAt(s);
    if (!cave) return;
    const [x, y, z] = Game.s.p, skier = Expedition.frame(cave, clamp(-z, cave.start, cave.end));
    if (!Expedition.inside(skier, x) || y - Game.s.leg >= Expedition.roof(skier, x, true)) return;
    const frame = Expedition.frame(cave, s);
    pos[0] = clamp(pos[0], frame.x - frame.left + 1.6, frame.x + frame.right - 1.6);
    const floor = Course.height(pos[0], pos[2], 0.5);
    const ceiling = Expedition.roof(frame, pos[0]);
    pos[1] = Math.min(pos[1], Math.max(floor + 0.75, ceiling - 0.70));
  }
  function refill() { clearCooldowns(); tell('goldRing', 1.55); }
  return { state, skills, holdTime, deathTime, active, challenge, skillAvailable, skillStatus, cooldownFor, reset, clearInput, request, before, airborne, landed,
    brakeGrip, takeoff, steerInChute, spinAngle, windup, jet, thrust, stopThrust, collide, clampCamera, fatal, refill };
})();
