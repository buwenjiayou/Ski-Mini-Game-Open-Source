// A capture uses its own clock and blocking. The skier and the bear have stopped simulating by this point.
const BearCapture = (() => {
  const launchAt = 0.28, strikeAt = 0.80, landAt = 1.04, fallenAt = 1.32;
  const farewellAt = 1.52, duration = 2.94;
  const up = [0, 1, 0];
  const ground = p => Course.height(p[0], p[2], 0.5);

  function begin(skier, bear, clear) {
    const start = { ...bear, pos: bear.pos.slice() };
    const feet = skier.p.slice();
    const delta = [feet[0] - start.pos[0], 0, feet[2] - start.pos[2]];
    const direction = v3.len(delta) > 0.01 ? v3.norm(delta) : [Math.sin(bear.yaw), 0, -Math.cos(bear.yaw)];
    const yaw = Math.atan2(direction[0], -direction[2]), angle = yaw - start.yaw;
    // Leave room for the muzzle on a steep grade. The lead paw reaches across the remaining gap.
    const standoff = 2.20 + 0.29 * smooth(0.10, 0.64, -bear.pitch);
    const advance = Math.max(0, v3.len(delta) - standoff);
    const slide = [0.76, 0.36, 0].find(metres => {
      const to = v3.mad(feet, direction, metres);
      return !metres || clear(feet[0], -feet[2], to[0], -to[2]);
    });
    return { start, direction, yaw, turn: Math.atan2(Math.sin(angle), Math.cos(angle)), advance, slide };
  }

  function bearAt(scene, time) {
    const { start, direction, turn, advance } = scene;
    const progress = smooth(launchAt, strikeAt + 0.06, time);
    const air = sat((time - launchAt) / (strikeAt - launchAt));
    const leap = 4 * air * (1 - air);
    const coil = smooth(0, launchAt, time) * (1 - smooth(launchAt, 0.48, time));
    const reach = smooth(launchAt, strikeAt - 0.06, time) * (1 - smooth(strikeAt, landAt + 0.12, time));
    const brace = smooth(strikeAt - 0.15, strikeAt + 0.07, time) * (1 - smooth(landAt, fallenAt, time));
    const aim = smooth(strikeAt - 0.17, strikeAt, time) * (1 - smooth(strikeAt + 0.05, landAt, time));
    const rise = 0.46 * leap;
    const pos = v3.mad(start.pos, direction, advance * progress);
    pos[1] = ground(pos) + rise;
    const yaw = start.yaw + turn * smoother(0, launchAt + 0.09, time);
    const n = Course.normal(pos[0], pos[2], 0.85);
    const slope = Math.atan2(Math.cos(yaw) * n[2] - Math.sin(yaw) * n[0], n[1]);
    const pitch = lerp(start.pitch, clamp(slope, -1.31, 0.62), smooth(0, launchAt + 0.18, time));
    const stop = smooth(0, launchAt, time);
    const mouth = lerp(smooth(0, 0.56, start.roar), 0.78 * reach + 0.14 * brace, smooth(0, 0.24, time));
    return { ...start, pos, yaw, pitch, lean: start.lean * (1 - stop), look: start.look * (1 - stop),
      strideSpeed: start.strideSpeed * (1 - stop), stride: (start.stride + 0.15 * stop) % 1,
      time: start.time + time * 0.26, mouth, rise, coil, reach, brace, aim, pawTarget: scene.skier?.pawTarget };
  }

  function poseSkier(scene, root, pose, time) {
    if (!scene.skier) {
      const n = Course.normal(root.pos[0], root.pos[2], 0.6).slice();
      let across = v3.norm(v3.cross(scene.direction, n));
      if (v3.dot(root.fwd, across) < 0) across = v3.mul(across, -1);
      const side = sign(v3.dot(v3.cross(across, n), scene.direction));
      const right = v3.cross(root.fwd, root.nrm);
      // Target the tail of the nearer ski so the paw can knock it sideways while the torsos stay apart.
      const pawTarget = v3.mad(root.pos, root.fwd, -0.80 * v3.dot(root.fwd, scene.direction));
      const nearSki = v3.mad(pawTarget, right, -0.17 * sign(v3.dot(right, scene.direction)));
      nearSki[1] = ground(nearSki) + 0.16;
      scene.skier = { pos: root.pos.slice(), fwd: root.fwd.slice(), nrm: root.nrm.slice(), n, across, side,
        pawTarget: nearSki, lift: root.pos[1] - ground(root.pos), pose: { ...pose, armL: pose.armL.slice(), armR: pose.armR.slice() } };
    }
    const initial = scene.skier;
    const fall = smooth(strikeAt, fallenAt, time);
    const impact = smooth(strikeAt - 0.06, strikeAt + 0.13, time);
    const slide = smoother(strikeAt, fallenAt, time);
    const angle = 1.47 * fall * initial.side;
    const normal = v3.norm(v3.lerp(initial.nrm, initial.n, fall));
    const direction = v3.lerp(initial.fwd, initial.across, fall);
    const fwd = v3.norm(v3.mad(direction, normal, -v3.dot(direction, normal)));
    const pos = v3.mad(initial.pos, scene.direction, scene.slide * slide);
    const air = Math.max(0, initial.lift) * (1 - smooth(0, landAt, time));
    pos[1] = ground(pos) + lerp(Math.min(0, initial.lift), 0.29, fall) + air;
    root.pos = pos;
    root.fwd = fwd;
    root.nrm = v3.mad(v3.mul(normal, Math.cos(angle)), v3.cross(fwd, normal), Math.sin(angle));
    const p = initial.pose;
    pose.tuck = p.tuck * (1 - impact);
    pose.crouch = lerp(p.crouch, 0.25, impact);
    pose.lean = p.lean * (1 - fall);
    pose.tilt = p.tilt * (1 - fall);
    pose.air = p.air * (1 - smooth(0, landAt, time));
    pose.armL = v3.lerp(p.armL, [-0.15, lerp(0.18, -0.10, fall), -0.15], impact);
    pose.armR = v3.lerp(p.armR, [0.15, lerp(0.22, -0.14, fall), -0.17], impact);
    pose.plantL = p.plantL * (1 - impact); pose.plantR = p.plantR * (1 - impact);
    pose.dp = p.dp * (1 - impact); pose.dpn = p.dpn * (1 - impact);
    pose.onSnow = fall > 0 ? 0 : p.onSnow;
  }

  function framingPoints(scene) {
    const points = [];
    // Include muzzle, ears, tail and all four paws through the leap, with room for the skier's skis and poles.
    for (const time of [0, launchAt, 0.55, strikeAt, landAt, fallenAt]) {
      const bear = bearAt(scene, time);
      const basis = m4.mul(m4.rotY(-bear.yaw), m4.rotX(bear.pitch));
      for (const x of [-0.84, 0.84]) for (const y of [-0.25, 2.17]) for (const z of [-2.00, 1.55]) {
        points.push(v3.add(bear.pos, m4.tp(basis, [x, y, z])));
      }
    }
    const { pos, lift } = scene.skier;
    for (const x of [-1.22, 1.22]) for (const z of [-1.22, 1.22]) {
      points.push([pos[0] + x, pos[1] + 2.13, pos[2] + z], [pos[0] + x, pos[1] - lift - 0.22, pos[2] + z]);
      points.push(v3.add(v3.mad(pos, scene.direction, scene.slide), [x, 0.9 - lift, z]));
    }
    return points;
  }

  function chooseShot(scene, near) {
    const bear = scene.start.pos, skier = scene.skier.pos;
    const target = v3.mad(v3.lerp(bear, skier, 0.51), up, 1.02);
    const points = framingPoints(scene);
    const front = v3.mad(bear, scene.direction, scene.advance);
    front[1] = ground(front);
    const subjects = [v3.mad(bear, up, 0.75), v3.mad(bear, up, 1.85),
      v3.mad(front, up, 0.60), v3.mad(front, up, 2.04), v3.mad(skier, up, 0.80)];
    const trees = [], blocks = [];
    Course.treesInBounds(target[0] - 13, target[0] + 13, target[2] - 13, target[2] + 13, tree => trees.push(tree));
    for (const segment of Expedition.nearby(-target[2], 15, 15)) {
      for (const block of segment.expedition?.blocks || []) {
        const [left, right, back, front] = Expedition.blockSurface(block).bounds;
        blocks.push({ left, right, back, front, top: Course.height(block.x, -block.s, 0.5) + block.height });
      }
    }
    function blocked(p) {
      const [x, y, z] = p;
      if (ground(p) + 0.10 > y) return true;
      const cave = Expedition.caveAt(-z);
      if (cave) {
        const f = Expedition.frame(cave, -z);
        if (x > f.x - f.left - f.shell && x < f.x + f.right + f.shell &&
            y < Expedition.roof(f, x, true) + near && (!Expedition.inside(f, x) || y > Expedition.roof(f, x) - near)) return true;
      }
      return trees.some(tree => Math.hypot(tree.x - x, tree.z - z) < tree.r * 0.73) ||
        blocks.some(b => x > b.left && x < b.right && z > b.back && z < b.front && y < b.top + 0.25);
    }
    let best, score = Infinity;
    // Prefer a low three-quarter shot. Try the other side and higher positions at a bank, cave wall or tree line.
    for (const height of [0.90, 2.45, 4.2]) for (const angle of [1.18, -1.18, 1.54, -1.54, 0.87, -0.87, 2.05, -2.05]) {
      for (const distance of [6.05, 8.4]) {
        const yaw = scene.yaw + angle;
        const pos = v3.mad(target, [Math.sin(yaw), 0, -Math.cos(yaw)], distance);
        pos[1] = Math.max(ground(pos) + 0.65, pos[1] + height);
        AdventureRun.clampCamera(pos);
        const forward = v3.norm(v3.sub(target, pos));
        if (points.some(p => v3.dot(v3.sub(p, pos), forward) < 1.5)) continue;
        let covered = Number(blocked(pos)) * 2;
        for (const subject of subjects) {
          const ray = v3.sub(subject, pos);
          for (let i = 1; i <= 8; i++) {
            if (!blocked(v3.mad(pos, ray, i / 9))) continue;
            covered++;
            break;
          }
        }
        const shot = { pos, target, points };
        if (covered === 0) return shot;
        if (covered < score) { best = shot; score = covered; }
      }
    }
    return best || { pos: v3.add(target, [5, 5, 5]), target, points };
  }

  function camera(scene, aspect, near) {
    const { pos, target, points } = scene.shot ||= chooseShot(scene, near);
    const forward = v3.norm(v3.sub(target, pos)), right = v3.norm(v3.cross(forward, up));
    const vertical = v3.cross(right, forward);
    let half = 0.46;
    for (const point of points) {
      const rel = v3.sub(point, pos), depth = Math.max(near, v3.dot(rel, forward));
      half = Math.max(half, Math.abs(v3.dot(rel, right)) / (0.87 * depth * aspect), Math.abs(v3.dot(rel, vertical)) / (0.85 * depth));
    }
    return { pos, target, fov: 2 * Math.atan(half) };
  }

  return { begin, bearAt, poseSkier, camera, strikeAt, landAt, farewellAt, duration };
})();
