// Authored descent. Distances are metres down the same fall line as Course.
const Expedition = (() => {
  const seed = 620417;
  const mountain = { id: 'ice-ridge', seed, zh: '专业赛道', en: 'Pro Course', released: true };
  const sections = [
    { type: 'bowl', len: 214, width: 31, slope: 0.34, zh: '天际陡降', en: 'Summit Drop' },
    { type: 'kickers', len: 202, width: 27, slope: 0.27, zh: '飞跃雪场', en: 'Freestyle Park' },
    { type: 'gully', len: 118, width: 19, slope: 0.21, zh: '冰脊隧道', en: 'Ice Tunnel' },
    { type: 'bowl', len: 191, width: 25, slope: 0.24, zh: '蓝冰窟', en: 'Blue Ice Cavern' },
  ];
  const jumps = [
    { s: 237, u: 0, len: 18, wid: 11, h: 4.8, kind: 'kicker', mark: true },
    { s: 339, u: 0, len: 18, wid: 12, h: 5.3, kind: 'kicker', mark: true },
  ];
  const blocks = [
    { s: 308, x: 0, halfWidth: 3.7, depth: 1.75, height: 1.45, yaw: 0.14, shape: 'shelf', seed: 31 },
    { s: 400, x: 0, halfWidth: 3.8, depth: 2.35, height: 1.9, yaw: -0.24, shape: 'ridge', seed: 48 },
  ];
  const caves = [
    { start: 446, end: 520, width: 8.5, height: 7.8, chamber: 0.7, phase: 0.3, bends: 1, offset: 6.2 },
    { start: 554, end: 690, width: 9.7, height: 9.6, chamber: 2.5, phase: 2.1, bends: 2, offset: -9.3 },
  ];
  const icicles = [
    { s: 471, u: 0, length: 2.4, radius: 0.56 },
    { s: 502, u: 3.5, length: 2.8, radius: 0.65 },
    { s: 580, u: -3.2, length: 3.7, radius: 0.85 },
    { s: 616, u: 1.6, length: 4.4, radius: 0.96 },
    { s: 655, u: 0, length: 3.1, radius: 0.83 },
  ];
  const blockShapes = {
    shelf: { shoulder: 0.84, crown: 0.53, height: 0.81, tilt: 0.10, rough: 0.15 },
    ridge: { shoulder: 0.68, crown: 0.40, height: 0.64, tilt: 0.26, rough: 0.20 },
    crag: { shoulder: 0.76, crown: 0.36, height: 0.71, tilt: 0.18, rough: 0.32 },
  };
  const shapes = Object.keys(blockShapes);
  const order = ['park', 'cave', 'slope'];
  const nextSeed = () => Math.floor(Math.random() * 0x100000000) >>> 0;
  function placeBlocks(index, start, layout, length, cave, ice) {
    const rng = RNG(layout ^ Math.imul(index + 1, 0xc2b2ae35));
    const between = (a, b) => lerp(a, b, rng());
    const firstShape = Math.floor(rng() * shapes.length), side = rng() < 0.5 ? -1 : 1;
    function block(s, x, i, narrow = false) {
      const shape = shapes[(firstShape + i) % shapes.length];
      return { s, x, shape, seed: Math.floor(rng() * 0x100000000), yaw: between(-0.66, 0.66),
        halfWidth: narrow ? between(1.65, 2.45) : between(2.45, 3.8),
        depth: between(1.45, 2.85), height: shape === 'shelf' ? between(1.15, 1.6) : between(1.5, 2.24) };
    }
    if (cave) {
      const result = [];
      for (let i = 1; i < ice.length && result.length < 2; i++) {
        if (ice[i].s - ice[i - 1].s < 25) continue;
        const s = (ice[i].s + ice[i - 1].s) / 2;
        const x = center(cave, s) + side * (result.length ? -1 : 1) * cave.width * 0.54;
        result.push(block(s, x, result.length, true));
      }
      if (index >= sections.length) result.push(block(cave.end + 24, -side * between(2.5, 5), result.length));
      return result;
    }
    const count = length < 180 ? 3 : 4;
    return Array.from({ length: count }, (_, i) => {
      const s = start + 34 + (length - 62) * i / (count - 1) + between(-4, 4);
      const x = side * (i % 2 ? -1 : 1) * (i === 1 ? between(0.3, 2) : between(4.4, 6.8));
      return block(s, x, i);
    });
  }
  function section(index, start, layout) {
    if (index < sections.length) {
      const section = { ...sections[index] };
      if (index === 1) Object.assign(section, { jumps, blocks: blocks.map(block => ({ ...block })) });
      if (index >= 2) {
        section.cave = caves[index - 2];
        section.ice = icicles.filter(ice => ice.s >= section.cave.start && ice.s <= section.cave.end);
        section.blocks = placeBlocks(index, start, seed, section.len, section.cave, section.ice);
      }
      return section;
    }
    const slot = index - sections.length, block = Math.floor(slot / order.length);
    const deck = order.slice(), deal = RNG(layout ^ Math.imul(block + 1, 0x9e3779b1));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(deal() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const rng = RNG(layout ^ Math.imul(index + 1, 0x85ebca6b));
    const between = (a, b) => lerp(a, b, rng());
    const kind = deck[slot % deck.length];
    if (kind === 'park') {
      const high = rng() < 0.48;
      const ramp = (s, h, len, wid) => ({ s, u: between(-4, 4), h, len, wid, kind: 'kicker', mark: true });
      return { type: 'kickers', len: 246, width: 27, slope: 0.32, zh: '野雪跳台', en: 'Backcountry Jumps', jumps: [
        ramp(start + between(22, 43), between(2.4, 4.6), between(15, 19), 14),
        ramp(start + between(110, 137), high ? between(8.5, 11.5) : between(3.0, 5.5), high ? 37 : 21, high ? 17 : 14),
      ] };
    }
    if (kind === 'cave') {
      const entry = start + between(32, 55), length = between(68, 148);
      const cave = { start: entry, end: entry + length, width: between(8.8, 11.2), height: between(8.6, 11),
        chamber: between(1.0, 3.6), phase: between(0, TAU) };
      const count = Math.floor(length / 24);
      const ice = Array.from({ length: count }, (_, i) => ({
        s: entry + 16 + (i + between(0.15, 0.75)) * ((length - 29) / count),
        u: between(-0.48, 0.48) * cave.width, length: between(2.2, 3.8), radius: between(0.55, 0.91),
      }));
      cave.bends = length >= 108 && rng() < 0.72 ? 2 : 1;
      cave.offset = (rng() < 0.5 ? -1 : 1) * (cave.bends === 2 ? between(7.4, 10.1) : between(4.6, 6.7));
      const len = cave.end - start + 45;
      return { type: 'bowl', len, width: 25, slope: 0.25, zh: '蓝冰窟', en: 'Blue Ice Cavern', cave, ice,
        blocks: placeBlocks(index, start, layout, len, cave, ice) };
    }
    const len = between(145, 225);
    return { type: 'bowl', len, width: 30, slope: between(0.24, 0.36), zh: '山间雪坡', en: 'Open Snowfield',
      blocks: placeBlocks(index, start, layout, len) };
  }
  function nearby(s, behind, ahead) {
    const first = Course.segAt(s - behind).idx, last = Course.segAt(s + ahead).idx;
    return Course.segs.slice(first, last + 1);
  }
  function available() {
    /*native{*/if (typeof self !== 'undefined' && self.COLD_SMOKE?.createGraphics) return false;/*}native*/
    return true;
  }
  function grade(s, fallback) {
    if (s >= 192) return lerp(0.32, fallback, smooth(192, 214, s));
    const runIn = lerp(0.13, 0.40, smooth(25, 58, s));
    const face = 0.90 * smooth(54, 82, s) * (1 - smooth(119, 161, s));
    const drop = 2.45 * smooth(113, 120, s) * (1 - smooth(133, 150, s));
    return lerp(runIn + face + drop, 0.32, smooth(156, 190, s));
  }
  const progress = (cave, s) => sat((s - cave.start) / (cave.end - cave.start));
  function center(cave, s) {
    const t = progress(cave, s);
    return cave.offset * Math.sin(cave.bends * PI * t) * smooth(0, 0.16, t) * smooth(1, 0.84, t);
  }
  function frame(cave, s) {
    const x = center(cave, s), d = s - cave.start, phase = cave.phase;
    const t = progress(cave, s), chamber = cave.chamber * Math.sin(PI * t) ** 2;
    const flare = 1 - smooth(0, 11, Math.min(d, cave.end - s));
    const span = cave.width + chamber + 1.35 * flare + 0.62 * Math.sin(d * 0.21 + phase) + 0.40 * vnoise2(d * 0.16, phase, 170);
    const lean = 0.92 * Math.sin(d * 0.075 + phase) + 0.30 * Math.sin(d * 0.31);
    return { x, s, y: Course.height(x, -s, 0.5), d, phase, left: span - lean, right: span + lean,
      height: cave.height + chamber * 0.72 + 0.78 * Math.sin(d * 0.12 + phase) + 0.38 * Math.cos(d * 0.27),
      shell: 1.65 + 0.55 * flare + 0.31 * Math.sin(d * 0.36 + phase) };
  }
  function archHeight(f, angle, outer) {
    // Ribs follow the slope at an angle and merge into deeper folds around the roof.
    const fold = 0.79 * Math.sin(f.d * 0.27 + angle * 4.2 + f.phase) +
      0.48 * Math.sin(f.d * 0.49 + angle * 8.6 - f.phase + 0.95 * Math.sin(f.d * 0.14 + angle * 2.8)) +
      0.22 * Math.sin(f.d * 1.39 - angle * 12.0);
    const rim = outer ? f.shell : 0;
    return f.y - 1.35 - rim * 0.35 + Math.sin(angle) ** 0.86 * (f.height + 1.35 + fold + rim * 1.35);
  }
  function arch(f, angle, outer = false) {
    const u = Math.cos(angle), span = u < 0 ? f.left : f.right;
    return [f.x + u * (span + (outer ? f.shell : 0)), archHeight(f, angle, outer), -f.s];
  }
  function roof(f, x, outer = false) {
    const u = x - f.x, span = (u < 0 ? f.left : f.right) + (outer ? f.shell : 0);
    return archHeight(f, Math.acos(clamp(u / span, -1, 1)), outer);
  }
  const inside = (f, x) => x > f.x - f.left && x < f.x + f.right;
  function caveAt(s) {
    const cave = Course.expedition && Course.segAt(s).expedition.cave;
    return cave && s >= cave.start && s <= cave.end ? cave : null;
  }
  const surfaces = new WeakMap();
  function blockSurface(block) {
    if (surfaces.has(block)) return surfaces.get(block);
    const { s, x, halfWidth, depth, height, yaw, shape, seed } = block;
    const profile = blockShapes[shape], rng = RNG(seed);
    const cos = Math.cos(yaw), sin = Math.sin(yaw), count = shape === 'crag' ? 12 : 16;
    const centerY = Course.height(x, -s, 0.5);
    function point(u, v, rise, bury = false) {
      const px = x + u * cos - v * sin, pz = -s + u * sin + v * cos;
      const ground = Course.height(px, pz, 0.5);
      return [px, bury ? ground - 0.50 : Math.max(ground + 0.065, lerp(ground, centerY, sat(rise / height)) + rise), pz];
    }
    const rings = [[], [], [], [], []], paint = new Map(), bias = rng() * TAU;
    for (let i = 0; i < count; i++) {
      const angle = TAU * (i + 0.40 * (rng() - 0.5)) / count;
      const jag = (rng() - 0.5) * profile.rough;
      const r = 1 + jag + 0.08 * Math.sin(3 * angle + bias);
      const u = r * halfWidth * Math.cos(angle), v = r * depth * Math.sin(angle);
      const shoulder = profile.shoulder + jag * 0.43;
      const crest = clamp(profile.height + profile.tilt * Math.cos(angle + bias) + jag, 0.37, 0.93);
      rings[0].push(point(u, v, 0, true));
      rings[1].push(point(u, v, 0.085));
      rings[2].push(point(u * 0.94, v * 0.94, height * (0.22 + jag * 0.55)));
      rings[3].push(point(u * shoulder, v * shoulder, height * crest));
      rings[4].push(point(u * profile.crown, v * profile.crown, height * (0.89 + jag * 0.40)));
      const drift = 0.56 + 0.30 * Math.sin(angle * 3 + bias) + 0.16 * Math.cos(angle * 5 - bias);
      paint.set(rings[2][i], 0.12 * drift);
      paint.set(rings[3][i], drift);
      paint.set(rings[4][i], 0.94);
    }
    const summit = point(halfWidth * 0.12 * Math.cos(bias), depth * 0.11 * Math.sin(bias), height);
    paint.set(summit, 1);
    const faces = [];
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      for (let layer = 0; layer < rings.length - 1; layer++) {
        const a = rings[layer], b = rings[layer + 1];
        faces.push({ p: [a[i], b[i], b[j]], layer }, { p: [a[i], b[j], a[j]], layer });
      }
      faces.push({ p: [rings[4][i], summit, rings[4][j]], layer: 4 });
    }
    const bed = rings[0], rim = rings[1];
    const bounds = [Math.min(...rim.map(p => p[0])), Math.max(...rim.map(p => p[0])),
      Math.min(...rim.map(p => p[2])), Math.max(...rim.map(p => p[2]))];
    const surface = { faces, paint, bounds, base: Math.min(...bed.map(p => p[1])) };
    surfaces.set(block, surface);
    return surface;
  }
  function blockTop(surface, x, z) {
    for (const { p: [a, b, c], layer } of surface.faces) {
      if (layer === 0) continue; // The buried skirt has no horizontal area.
      const bx = b[0] - a[0], bz = b[2] - a[2], cx = c[0] - a[0], cz = c[2] - a[2];
      const dx = x - a[0], dz = z - a[2], inv = 1 / (bx * cz - bz * cx);
      const u = (dx * cz - dz * cx) * inv, v = (bx * dz - bz * dx) * inv;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
    }
    return -Infinity;
  }
  const highJump = jump => jump.h >= 8;
  const summitDrop = s => s >= 111 && s < 193;
  const jumpNear = (s, x) => Course.segAt(s).expedition.jumps?.find(jump =>
    s >= jump.s + 0.67 * jump.len && s <= jump.s + jump.len + 11 && Math.abs(x - jump.u) < jump.wid * 0.5 + 0.9);
  function rescueAhead(s) {
    if (s > 82 && s < 115) return true;
    return Expedition.nearby(s, 0, 42).some(seg => seg.expedition.jumps?.some(jump => {
      const distance = jump.s + jump.len - s;
      return highJump(jump) && distance >= 0 && distance < 42;
    }));
  }
  return { seed, mountain, section, nextSeed, nearby, caveAt, grade, center, frame, arch, roof, inside, blockSurface,
    blockTop, highJump, summitDrop, jumpNear, rescueAhead, available };
})();
