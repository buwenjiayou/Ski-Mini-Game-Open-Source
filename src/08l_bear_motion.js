// Pose the legs against the same snow surface the bear navigates. The skin and the shadow share these transforms.
const BearMotion = (() => {
  const xAxis = [1, 0, 0], zAxis = [0, 0, 1];
  const neck = [0, 1.32, -0.82], jawHinge = [0, 1.07, -1.27];
  const around = (p, matrix) => m4.mul(m4.translate(p), m4.mul(matrix, m4.translate(v3.mul(p, -1))));
  const wrap = p => p - Math.floor(p);

  function limb(a, b) {
    const y = v3.norm(v3.sub(a, b));
    const x = v3.norm(v3.mad(xAxis, y, -y[0]));
    return m4.fromBasis(x, y, v3.cross(x, y), a);
  }

  function leg(id, side, front, phases) {
    const model = front ? BearModel.fore : BearModel.hind;
    const mirror = ([x, y, z]) => [side * x, y, z];
    const root = mirror(model.root), knee = mirror(model.knee), ankle = mirror(model.ankle);
    return { id, side, front, phases, root, ankle,
      upper: v3.len(v3.sub(knee, root)), lower: v3.len(v3.sub(ankle, knee)),
      bindUpper: m4.invert(limb(root, knee)), bindLower: m4.invert(limb(knee, ankle)),
      bindPaw: m4.translate(v3.mul(ankle, -1)) };
  }
  // Lateral walk, diagonal trot, then an asymmetric gallop with staggered forepaw landings.
  const legs = [
    leg('foreL', -1, true, [0.24, 0.50, 0.53]),
    leg('foreR',  1, true, [0.74, 1.00, 0.67]),
    leg('hindL', -1, false, [0, 0, 0]),
    leg('hindR',  1, false, [0.50, 0.50, 0.14]),
  ];
  const bones = ['chest', 'hips', 'head', 'jaw', ...legs.flatMap(({ id }) => [id + 'Upper', id + 'Lower', id + 'Paw'])];

  function solveLeg(rig, shoulder, target) {
    const delta = v3.sub(target, shoulder);
    const distance = v3.len(delta);
    const line = distance > 1e-5 ? v3.mul(delta, 1 / distance) : [0, -1, 0];
    const reach = clamp(distance, Math.abs(rig.upper - rig.lower) + 0.002, rig.upper + rig.lower - 0.003);
    const mid = (rig.upper ** 2 - rig.lower ** 2 + reach ** 2) / (2 * reach);
    const bend = Math.sqrt(Math.max(0, rig.upper ** 2 - mid ** 2));
    const pole = v3.norm(v3.mad(zAxis, line, -line[2]));
    const knee = v3.mad(v3.mad(shoulder, line, mid), pole, rig.front ? bend : -bend);
    return { knee, ankle: v3.mad(shoulder, line, reach) };
  }

  function plant(rig, yaw, flat, x, z, sole, lift) {
    const [ox, oy, oz] = flat;
    const dx = yaw[0] * x + yaw[8] * z, dz = yaw[2] * x + yaw[10] * z;
    const ground = Course.height(ox + dx, oz + dz, 0.5) - oy;
    const n = Course.normal(ox + dx, oz + dz, 0.38);
    const up = [yaw[0] * n[0] + yaw[2] * n[2], n[1], yaw[8] * n[0] + yaw[10] * n[2]];
    return { up, target: v3.mad([x, ground, z], up, rig.ankle[1] + sole + lift) };
  }

  function solve(state, origin, mouth) {
    const { pos, yaw, pitch, lean, look, stride, time, rise = 0, coil = 0, reach = 0, brace = 0, aim = 0, pawTarget } = state;
    const speed = state.strideSpeed, walk = smooth(0.05, 2.0, speed);
    const trot = smooth(2, 6.5, speed), gallop = smooth(7, 15, speed);
    const downhill = smooth(0.14, 0.92, -pitch), cadence = ChaseRun.cadence(speed);
    const facing = m4.rotY(-yaw), n = Course.normal(pos[0], pos[2], 0.85);
    const crossSlope = -Math.atan2(facing[0] * n[0] + facing[2] * n[2], n[1]);
    const base = m4.mul(m4.rotZ(clamp(crossSlope, -0.62, 0.62) + lean), m4.rotX(pitch));
    const groundFrame = m4.mul(m4.rotZ(clamp(crossSlope, -0.62, 0.62)), m4.rotX(pitch));
    const wave = stride * TAU, breath = 0.014 * Math.sin(time * 3.4);
    const load = 0.047 * Math.cos(2 * wave - 0.24);
    const flex = gallop * 0.21 * Math.cos(wave - 0.82);
    const bodyRock = gallop * 0.105 * Math.sin(wave - 0.35);
    const frontLoad = downhill * (0.078 + 0.033 * Math.cos(wave - 3.4));
    const torso = (height, shift, joint, angle) =>
      m4.mul(base, m4.mul(m4.translate([0, height, shift]), around(joint, m4.rotX(angle))));
    const chest = torso(breath - 0.060 * walk + walk * load - frontLoad - 0.18 * coil - 0.34 * brace,
      0.13 * flex - 0.14 * reach - 0.25 * aim, [0, 1.04, -0.45], bodyRock - 0.54 * flex - 0.046 * downhill + 0.22 * reach - 0.24 * brace);
    const hips = torso(breath - 0.045 * walk + walk * load - downhill * 0.023 - 0.24 * coil - 0.07 * brace,
      -0.18 * flex + 0.08 * coil, [0, 0.97, 0.73], bodyRock + 0.64 * flex - 0.18 * reach);
    const headPitch = -0.27 * pitch - 0.61 * bodyRock + 0.045 * gallop * Math.sin(wave - 1.7) + 0.16 * aim;
    const headTurn = around(neck, m4.mul(m4.rotY(-look - 0.24 * aim), m4.rotX(headPitch)));
    const head = m4.mul(chest, aim ? m4.mul(m4.translate([0, 0.11 * aim, 0.44 * aim]), headTurn) : headTurn);
    const jaw = m4.mul(head, around(jawHinge, m4.rotX(-0.58 * mouth)));
    const world = facing.slice();
    for (let i = 0; i < 3; i++) world[12 + i] = pos[i] - origin[i];
    const pose = { world, chest, hips, head, jaw };
    const feetLevel = rise ? [pos[0], pos[1] - rise, pos[2]] : pos;

    for (const rig of legs) {
      const [a, b, c] = rig.phases;
      const phase = wrap(stride - lerp(lerp(a, b, trot), c, gallop));
      const support = lerp(lerp(0.67, 0.44, trot), rig.front ? 0.225 : 0.21, gallop) + downhill * (rig.front ? 0.09 : 0.045);
      const swing = sat((phase - support) / (1 - support));
      const travel = Math.min(rig.front ? 1.02 : 0.96, speed * support / cadence);
      const sweep = phase < support ? phase / support - 0.5 : 0.5 - smoother(0.02, 0.96, swing);
      const lift = walk * (rig.front ? 0.24 + 0.24 * gallop : 0.21 + 0.18 * gallop) * Math.sin(PI * swing) ** 1.35;
      const curl = walk * (rig.front ? 0.56 : 0.41) * smooth(0, 0.27, swing) * (1 - smooth(0.48, 0.93, swing));
      const downhillReach = downhill * walk * (rig.front ? -0.22 : -0.04);
      const lunge = rig.front ? (rig.side > 0 ? -0.69 : -0.42) * reach : 0.24 * reach - 0.11 * coil;
      const stepUp = rig.front ? (rig.side > 0 ? 0.56 : 0.37) * reach : 0.20 * reach;
      const shoulder = m4.tp(rig.front ? chest : hips, rig.root);
      const [x, , z] = m4.tp(groundFrame, [rig.ankle[0] + rig.side * downhill * 0.065, 0,
        rig.ankle[2] + travel * sweep + downhillReach + lunge]);
      const contact = plant(rig, facing, feetLevel, x, z, 0.018, lift + stepUp);
      if (aim && pawTarget && rig.front && rig.side > 0) {
        const [dx, dy, dz] = v3.sub(pawTarget, pos);
        const ankleTarget = [facing[0] * dx + facing[2] * dz, dy + 0.08, facing[8] * dx + facing[10] * dz + 0.17];
        contact.target = v3.lerp(contact.target, ankleTarget, aim);
      }
      const { knee, ankle } = solveLeg(rig, shoulder, contact.target);
      const rear = v3.norm(v3.mad(zAxis, contact.up, -contact.up[2]));
      const foot = m4.fromBasis(v3.cross(contact.up, rear), contact.up, rear, ankle);
      pose[rig.id + 'Upper'] = m4.mul(limb(shoulder, knee), rig.bindUpper);
      pose[rig.id + 'Lower'] = m4.mul(limb(knee, ankle), rig.bindLower);
      pose[rig.id + 'Paw'] = m4.mul(m4.mul(foot, m4.rotX(curl)), rig.bindPaw);
    }
    return pose;
  }

  return { bones, solve };
})();
