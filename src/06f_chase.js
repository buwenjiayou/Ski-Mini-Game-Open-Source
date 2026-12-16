// The bear and the gold rings advance in the skier's fixed physics step.
const ChaseRun = (() => {
  const cooldownMultiplier = 5, warningDistance = 8, reach = 4.25;
  const minSpacing = 82, maxSpacing = 158;
  const startSpeed = 2.8, maxSpeed = 20, warmupTime = 9;
  const rearGap = 4.05, landingGap = 8.5;
  const bearRadius = 2.02;
  const state = { ready: false, pos: [0, 0, 0], yaw: 0, pitch: 0, lean: 0, look: 0, stride: 0, strideSpeed: 0, speed: 0, time: 0,
    gap: 0, danger: false, roar: 0, rings: [] };
  const route = {}, skierRoute = {}, forestGoal = {};
  let selected = false, startDistance, lastRing, nextRingId, random, pace, grace, roarDelay;
  let navigation, path, replan, huntingForest, waypoint, forestTarget;
  const active = () => selected && Course.expedition && AdventureRun.active() && !AdventureRun.challenge();
  const visible = () => state.ready && active() && (Game.mode === 'run' || Game.mode === 'hold' || Game.mode === 'dying' ||
    (Game.mode === 'dead' && !!AdventureRun.state.death?.capture));
  const speedLimit = time => lerp(startSpeed, maxSpeed, smooth(0, warmupTime, time));
  const cadence = speed => lerp(1.05, 1.85, smooth(0, 3.4, speed)) + 1.75 * smooth(3.4, 19, speed);

  function reset() {
    state.ready = false;
    state.rings.length = 0;
    navigation = null;
  }
  function select(on) {
    selected = on;
    reset();
  }
  function start(S) {
    if (!active()) return;
    startDistance = -S.p[2];
    navigation = AnimalNavigation.create(bearRadius, { throughCaves: true, treeCrowns: true });
    let spawn;
    for (let back = 11; back <= 53 && !spawn; back += 3) {
      const s = startDistance - back;
      spawn = AnimalNavigation.spawn(navigation, Course.at(s, route).cx + 1.7, s);
    }
    if (!spawn) return;
    const { x, s } = spawn;
    Object.assign(state, { ready: true, pos: [x, Course.height(x, -s, 0.5), -s], yaw: Course.yawAt(s), pitch: 0,
      lean: 0, look: 0, stride: 0, strideSpeed: 0, speed: 0, time: 0,
      gap: Math.hypot(x - S.p[0], startDistance - s), danger: false, roar: 0 });
    pace = 1.4; grace = roarDelay = replan = 0;
    path = []; waypoint = 1; huntingForest = false; forestTarget = null;
    state.rings.length = 0;
    random = RNG((Course.expeditionLayout ?? Course.seed) ^ 0x6e4935b7);
    lastRing = startDistance; nextRingId = 0;
    placeRing(startDistance + 36, startDistance + 45);
    fillRings(startDistance);
  }
  function ringSite(s, side, first) {
    // Leave the summit drop and the landings immediately after kickers clear.
    if (s > 91 && s < 187) return null;
    const stage = Course.segAt(s).expedition;
    const { cave, jumps, blocks, ice } = stage;
    if (jumps?.some(jump => {
      const lip = jump.s + jump.len;
      return s > lip - 8 && s < lip + (Expedition.highJump(jump) ? 30 : 11);
    })) return null;
    if (cave && (Math.abs(s - cave.start) < 7 || Math.abs(s - cave.end) < 7)) return null;
    const center = Course.at(s, route).cx, inside = cave && s > cave.start && s < cave.end;
    const x = center + side * (first ? 0.85 : inside ? 1.8 : 2.4);
    if (blocks?.some(block => Math.abs(block.s - s) < block.depth + 8 && Math.abs(block.x - x) < block.halfWidth + 3.1)) return null;
    if (ice?.some(icicle => Math.abs(icicle.s - s) < 10 && Math.abs(Expedition.center(cave, icicle.s) + icicle.u - x) < 3.2)) return null;
    return x;
  }
  function placeRing(min, max) {
    const preferred = Math.round(lerp(min, max, random())), side = random() < 0.5 ? -1 : 1, first = nextRingId === 0;
    const candidates = Array.from({ length: Math.floor(max) - Math.ceil(min) + 1 }, (_, i) => Math.ceil(min) + i)
      .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
    for (const s of candidates) {
      const x = ringSite(s, side, first) ?? ringSite(s, -side, first);
      if (x === null) continue;
      const yaw = Math.atan2(Course.at(s + 3, route).cx - Course.at(s - 3, route).cx, 6);
      const r = lerp(2.90, 3.25, random()), id = nextRingId++;
      state.rings.push({ id, s, x, y: Course.height(x, -s, 0.5) + 2.35, r, yaw,
        fx: Math.sin(yaw), fz: -Math.cos(yaw), hint: id % 3 === 0, pass: -1, splash: -1 });
      lastRing = s;
      return true;
    }
    return false;
  }
  function fillRings(distance) {
    while (lastRing < distance + 178) {
      if (!placeRing(lastRing + minSpacing, lastRing + maxSpacing)) {
        // A long hazardous stretch may defer the ring until the next safe patch of snow.
        lastRing += maxSpacing - minSpacing;
      }
    }
  }
  function updateRings(S, previousX, previousY, previousZ, distance) {
    if (lastRing < distance + 160) fillRings(distance);
    const [x, y, z] = S.p;
    for (const ring of state.rings) {
      if (ring.pass >= 0 || Math.abs(ring.s - distance) > ring.r + 2) continue;
      const a = (previousX - ring.x) * ring.fx + (previousZ + ring.s) * ring.fz;
      const b = (x - ring.x) * ring.fx + (z + ring.s) * ring.fz;
      if (a > 0 || b <= 0) continue;
      const t = a / (a - b);
      const horizontal = (lerp(previousX, x, t) - ring.x) * -ring.fz + (lerp(previousZ, z, t) + ring.s) * ring.fx;
      const vertical = lerp(previousY, y, t) + 0.82 - ring.y;
      if (horizontal * horizontal + vertical * vertical > ring.r * ring.r) continue;
      ring.pass = ring.splash = state.time;
      ring.hit = true;
      AdventureRun.refill();
      Game.events.push({ type: 'goldRing' });
    }
    while (state.rings.length && state.rings[0].s < distance - 45) state.rings.shift();
  }
  function moveBear(S, dt, distance) {
    const [x, , z] = state.pos, s = -z, forward = Math.max(0, -S.v[2]), gap = distance - s;
    const road = Course.at(distance, skierRoute), cave = Expedition.caveAt(distance);
    const offset = S.p[0] - road.cx, deviation = Math.abs(offset);
    const shortcut = smooth(cave ? 4.2 : 6.8, cave ? 8 : 19, deviation);
    const base = lerp(1.4, 12.7, smooth(12, 94, distance - startDistance));
    grace = AdventureRun.state.rescue ? 1.25 : Math.max(0, grace - dt);
    const protectedLanding = grace > 0;
    const minimumGap = protectedLanding ? landingGap : rearGap;
    const retreat = S.v[2] > 0.2 && gap < minimumGap + 2.1;
    const targetGap = lerp(11, 0.2, shortcut);
    const desired = protectedLanding ? Math.max(0, forward + (gap - 13) * 1.25) :
      Math.max(base, forward * 0.94 + (gap - targetGap) * 1.7);
    const cap = speedLimit(state.time);
    pace = damp(pace, Math.min(desired, cap), 3.2, dt);
    const bearRoad = Course.at(s, route);
    const forest = (deviation > road.hw - 6 || Math.abs(x - bearRoad.cx) > bearRoad.hw - 5) &&
      !cave && !Expedition.caveAt(s);
    if (forest !== huntingForest) {
      huntingForest = forest;
      path = []; forestTarget = null; replan = 0;
    }
    const next = retreat ? backAway(x, s, S.v[2], gap, minimumGap, cap, dt) :
      advanceBear(S.p[0], offset, bearRoad.cx, x, s, gap, minimumGap, protectedLanding, dt);
    const nextX = next.x, nextS = next.s, nextZ = -nextS, nextY = Course.height(nextX, nextZ, 0.5);
    const advance = (nextS - s) / dt, lateral = (nextX - x) / dt;
    const direction = retreat ? -1 : 1;
    state.speed = Math.hypot(advance, lateral);
    let turn = 0;
    if (state.speed > 0.15) {
      const targetYaw = Math.atan2(lateral * direction, forest ? advance * direction : Math.max(advance * direction, 0.45));
      turn = targetYaw - state.yaw;
    } else if (forest) {
      turn = Math.atan2(S.p[0] - nextX, Math.max(0.2, distance - nextS)) - state.yaw;
    }
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    state.yaw += turn * (1 - Math.exp(-8 * dt));
    state.lean = damp(state.lean, -clamp(turn, -0.7, 0.7) * 0.25 * smooth(1, 11, state.speed), 9, dt);
    const sight = Math.atan2(S.p[0] - nextX, Math.max(1, distance - nextS)) - state.yaw;
    state.look = damp(state.look, clamp(Math.atan2(Math.sin(sight), Math.cos(sight)), -0.52, 0.52), 6, dt);
    const normal = Course.normal(nextX, nextZ, 0.85);
    const grade = Math.atan2(Math.cos(state.yaw) * normal[2] - Math.sin(state.yaw) * normal[0], normal[1]);
    state.pitch = damp(state.pitch, clamp(grade, -1.31, 0.62), 12, dt);
    state.strideSpeed = damp(state.strideSpeed, state.speed, 12, dt);
    const strideDelta = cadence(state.strideSpeed) * smooth(0.03, 1.2, state.strideSpeed) * dt;
    state.stride = (state.stride + 1 + direction * strideDelta) % 1;
    state.pos[0] = nextX; state.pos[1] = nextY; state.pos[2] = nextZ;
    state.gap = Math.hypot(nextX - S.p[0], nextZ - S.p[2]);
    const sameLevel = Math.abs(nextY - S.p[1]) < 2.4;
    state.danger = !protectedLanding && sameLevel && state.gap < (state.danger ? warningDistance + 1.2 : warningDistance);
    roarDelay = Math.max(0, roarDelay - dt);
    state.roar = Math.max(0, state.roar - dt);
    if (state.danger && roarDelay === 0) {
      state.roar = 1.1; roarDelay = 3.8;
      Game.events.push({ type: 'bearRoar', side: clamp((nextX - S.p[0]) / 5, -1, 1), close: smooth(warningDistance, reach, state.gap) });
    }
    if (!protectedLanding && sameLevel && state.gap <= reach &&
        AnimalNavigation.sweep(navigation, nextX, nextS, S.p[0], distance)) {
      AdventureRun.fatal('bearCatch', Math.sign(S.p[0] - nextX) || 1);
    }
  }

  function backAway(x, s, uphillSpeed, gap, minimumGap, cap, dt) {
    // Back off along clear ground when a skid or a ramp sends the skier uphill.
    replan = 0;
    forestTarget = null;
    const speed = clamp(uphillSpeed + (minimumGap + 1.5 - gap) * 2, 0, cap);
    const next = AnimalNavigation.roam(navigation, x, s, x, s - speed * dt, dt);
    return next.s <= s ? next : { x, s };
  }

  function advanceBear(playerX, playerOffset, center, x, s, gap, minimumGap, protectedLanding, dt) {
    const den = smooth(10, rearGap, gap);
    const offset = lerp(clamp(playerOffset + 1.65, -4.5, 4.5), playerX - center, den);
    const forwardRoom = Math.max(0, gap - minimumGap);
    replan -= dt;
    if (huntingForest) {
      const targetS = s + Math.min(28, forwardRoom);
      const targetX = Course.at(targetS, forestGoal).cx + playerOffset;
      // Finish a detour around a tree before replacing it with a similar route.
      if (replan <= 0 && (!forestTarget || Math.abs(targetX - forestTarget.x) > 1.8 || Math.abs(targetS - forestTarget.s) > 4.5)) {
        path = AnimalNavigation.forestRoute(navigation, x, s, targetX, targetS);
        waypoint = Math.min(1, path.length - 1);
        forestTarget = { x: targetX, s: targetS };
        replan = 0.15;
      }
    } else if (replan <= 0) {
      path = AnimalNavigation.route(navigation, x, s, offset, path);
      replan = 0.22;
    }
    if (huntingForest && waypoint < path.length - 1 && Math.hypot(path[waypoint].x - x, path[waypoint].s - s) < 0.025) waypoint++;
    const guide = huntingForest ? path[waypoint] : AnimalNavigation.guide(path, x, s);
    const along = huntingForest ? guide.s - s : Math.max(0, guide.s - s), across = guide.x - x;
    const remaining = Math.hypot(along, across);
    let speed = pace;
    if (huntingForest) {
      const heading = Math.atan2(across, along) - state.yaw;
      const turn = Math.abs(Math.atan2(Math.sin(heading), Math.cos(heading)));
      speed *= lerp(1, 0.40, smooth(0.42, 2.35, turn));
      if (waypoint === path.length - 1) speed = Math.min(speed, Math.max(0.75, Math.sqrt(32 * remaining)));
    }
    const budget = speed * dt;
    const scale = Math.min(1, budget / Math.max(1e-6, remaining), along > 1e-6 ? forwardRoom / along : 1);
    const alongStep = along * scale;
    let nextX = x + across * scale, nextS = s + alongStep;
    if (forwardRoom < 0.25 && !protectedLanding && !huntingForest) {
      const sideStep = Math.sqrt(Math.max(0, budget * budget - alongStep * alongStep));
      const closeX = x + clamp((center + offset - x) * dt * 2.8, -sideStep, sideStep);
      if (AnimalNavigation.sweep(navigation, x, s, closeX, nextS)) nextX = closeX;
    }
    if (!AnimalNavigation.sweep(navigation, x, s, nextX, nextS)) {
      nextX = x; nextS = s; forestTarget = null; replan = Math.min(replan, 0.06);
    }
    return { x: nextX, s: nextS };
  }
  function step(S, dt, previousX, previousY, previousZ) {
    if (!state.ready || Game.mode !== 'run' || !active()) return;
    state.time += dt;
    const distance = -S.p[2];
    updateRings(S, previousX, previousY, previousZ, distance);
    moveBear(S, dt, distance);
  }
  const nextRing = distance => state.rings.find(ring => ring.pass < 0 && ring.s > distance);
  function capture(S) {
    if (!state.ready || !active()) return null;
    return BearCapture.begin(S, state, (x, s, toX, toS) => AnimalNavigation.sweep(navigation, x, s, toX, toS));
  }
  return { state, active, visible, select, reset, start, step, nextRing, capture, cooldownMultiplier, minSpacing, maxSpacing, speedLimit, cadence };
})();
