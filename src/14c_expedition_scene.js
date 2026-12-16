// Ice, course markers and the rescue canopy share one world-space mesh material.
const ExpeditionScene = (() => {
  let gfx, pipe, shadow, fx, jetPipe, mistTex, icicleMeshes, canopyMesh, cordMesh, shardMesh;
  let revision, race = false, band = NaN, visible = [], jetTimer = 0;
  const courseMeshes = new Map(), warnings = new Map();
  Variants.def('waterfx', '水幕特效', [['a', '关闭'], ['b', '标准'], ['c', '增强']], 'b');
  // Kenney Particle Pack smoke_01, CC0 (https://kenney.nl/assets/particle-pack), alpha downsampled to 48 x 48.
  const mistMask =
    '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' +
    'AAAAAAAAAAABAgIDBQcJCw0NDhMSEg8MDRIUFBoqLSopHxQMCQcGBQMAAAAAAAAAAAAAAAAAAAAAAQICBAUHCQ0REQ8KCwoI' +
    'BwoOFCIsKR8ZEw0IBwUEAwEAAAAAAAAAAAAAAAAAAAAAAAIDAwUHCA0PDwoHBgYHBwoMDRUdHRMOCgcGBQMDAQAAAAAAAAAA' +
    'AAAAAAAAAAAAAAIEBAUICg0NCwkHBQUFBggKCw8NDgkGBQQEAwEAAAAAAAAAAAAAAAAAAAAAAAAAAAACAwQICgwLCQcGBQQE' +
    'BAcICQgGBQMDAgEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQMGCQkHBwUEAwQFBgcICAYEAwECAQEAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAEDBQUEBAMCAgMFBwgIBgYDAgEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQICAQEAAQIE' +
    'BgYHBgQCAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAECBAQEAwIBAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
    'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const orange = [1.0, 0.28, 0.045, 0], pale = [0.84, 0.92, 1, 0];
  const ground = (x, s) => Course.height(x, -s, 0.5);

  function mesh(build, existing) {
    const vertices = [];
    function tri(a, b, c, color, normals) {
      const n = normals ? null : v3.norm(v3.cross(v3.sub(b, a), v3.sub(c, a)));
      const shaded = Array.isArray(color[0]);
      [a, b, c].forEach((p, i) => vertices.push(...p, ...(normals ? normals[i] : n), ...(shaded ? color[i] : color)));
    }
    const quad = (a, b, c, d, color, normals) => {
      const shaded = Array.isArray(color[0]);
      tri(a, b, c, shaded ? [color[0], color[1], color[2]] : color, normals && [normals[0], normals[1], normals[2]]);
      tri(a, c, d, shaded ? [color[0], color[2], color[3]] : color, normals && [normals[0], normals[2], normals[3]]);
    };
    build(tri, quad);
    const count = vertices.length / 10;
    const data = new Float32Array(vertices);
    if (existing) {
      gfx.updateBuffer(existing.vb, 0, data);
      existing.count = count;
      return existing;
    }
    return { vb: gfx.buffer(data, 'vertex', true), count };
  }
  function makeIcicle(tri, quad, base, radius, length, seed, direction = -1) {
    const rng = RNG(seed), phase = rng() * TAU, sides = 9;
    const [x, y, z] = base, bend = (rng() - 0.5) * 0.63, skew = (rng() - 0.5) * 0.58;
    const ribs = Array.from({ length: sides }, () => 0.79 + rng() * 0.38);
    const tiers = [[-0.06, 1], [0.10, 0.90], [0.32, 0.56], [0.56, 0.39], [0.77, 0.24], [0.91, 0.09]];
    const rings = tiers.map(([t, r], row) => {
      const fade = t * t;
      return ribs.map((ridge, j) => {
        const a = TAU * j / sides + phase + 0.10 * t;
        const w = radius * r * ridge * (0.95 + 0.13 * Math.sin(row * 2.5 + j * 0.93));
        return [x + w * Math.cos(a) + radius * bend * fade,
          y + direction * (length * t + radius * 0.07 * Math.sin(j * 2 + row)),
          z + w * Math.sin(a) * 0.82 + radius * skew * fade];
      });
    });
    const tip = [x + radius * bend, y + direction * length, z + radius * skew];
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const tint = 0.86 + rng() * 0.40, mode = direction < 0 ? 3.25 : 1;
      const color = [0.29 * tint, 0.61 * tint, 0.77 * tint, mode];
      for (let i = 0; i < rings.length - 1; i++) {
        quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], color);
      }
      tri(rings[rings.length - 1][j], rings[rings.length - 1][k], tip, color);
    }
  }

  const lampSpacing = 16, firstLamp = 8;
  function caveFixtures(cave) {
    const lights = [];
    for (let s = cave.start + firstLamp; s < cave.end - 4; s += lampSpacing) {
      const f = Expedition.frame(cave, s);
      const [x, roof] = Expedition.arch(f, PI / 2 + 0.12 * Math.sin(f.d * 0.23 + f.phase));
      lights.push({ s, x, y: roof - 0.50 });
    }
    return lights;
  }
  function caveShell(quad, cave) {
    const rows = Math.ceil((cave.end - cave.start) / 1.28), sides = 36, skirt = 6;
    const frames = Array.from({ length: rows + 1 }, (_, i) => Expedition.frame(cave, lerp(cave.start, cave.end, i / rows)));
    const angles = frames.map(({ d, phase }) => {
      const start = PI * (0.16 + 0.025 * Math.sin(d * 0.28 + phase) + 0.019 * Math.sin(d * 0.61));
      const end = PI * (0.85 + 0.032 * Math.sin(d * 0.24 - phase) + 0.013 * Math.cos(d * 0.56));
      return Array.from({ length: sides + 1 }, (_, j) => j < skirt ? start * j / skirt :
        j > sides - skirt ? lerp(end, PI, (j - sides + skirt) / skirt) : lerp(start, end, (j - skirt) / (sides - 2 * skirt)));
    });
    const inner = frames.map((f, i) => angles[i].map(a => Expedition.arch(f, a)));
    const outer = frames.map((f, i) => angles[i].map((a, j) => {
      const p = Expedition.arch(f, a, true);
      const cover = Math.sin(PI * sat((j - skirt) / (sides - 2 * skirt))) ** 0.64;
      p[1] += cover * (0.20 + 0.61 * Math.sin(a) ** 3) * (1 + 0.43 * vnoise2(f.d * 0.21, a * 3.5, 168));
      return p;
    }));
    for (const [shell, outside] of [[inner, false], [outer, true]]) {
      const normals = shell.map((row, i) => row.map((p, j) => {
        const along = v3.sub(shell[Math.min(rows, i + 1)][j], shell[Math.max(0, i - 1)][j]);
        const around = v3.sub(row[Math.min(sides, j + 1)], row[Math.max(0, j - 1)]);
        return v3.norm(outside ? v3.cross(along, around) : v3.cross(around, along));
      }));
      const tints = frames.map(f => angles[0].map((_, j) => vnoise2(f.d * 0.17, j * 0.42, 131)));
      const pigment = (i, j, snow) => {
        const t = tints[i][j];
        if (snow) return [0.90 + 0.07 * t, 0.95 + 0.04 * t, 0.99, 4];
        if (outside) return [0.28 + 0.08 * t, 0.49 + 0.10 * t, 0.63 + 0.10 * t, 1];
        return [0.11 + 0.055 * t, 0.30 + 0.08 * t, 0.51 + 0.12 * t, 3];
      };
      for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) {
        const snow = outside && j >= skirt && j < sides - skirt;
        const color = [pigment(i, j, snow), pigment(i + 1, j, snow), pigment(i + 1, j + 1, snow), pigment(i, j + 1, snow)];
        quad(shell[i][j], shell[i + 1][j], shell[i + 1][j + 1], shell[i][j + 1], color,
          [normals[i][j], normals[i + 1][j], normals[i + 1][j + 1], normals[i][j + 1]]);
      }
    }
    // The tunnel mouth exposes the fractured ice between the interior and the snow-covered shell.
    for (const i of [0, rows]) for (let j = 0; j < sides; j++) {
      const a = inner[i][j], b = inner[i][j + 1], c = outer[i][j + 1], d = outer[i][j];
      const lip = (p, q, a) => {
        const bevel = 0.38 + 0.18 * Math.sin(a * 5.4 + cave.phase);
        const relief = 0.18 + Math.sin(a) * (0.44 + 0.76 * Math.sin(a * 8.7 + cave.phase) ** 2);
        return [lerp(p[0], q[0], bevel), lerp(p[1], q[1], bevel), p[2] + (i === 0 ? relief : -relief)];
      };
      const m = lip(a, d, angles[i][j]), n = lip(b, c, angles[i][j + 1]);
      quad(a, m, n, b, [0.28, 0.55, 0.70, 1]);
      const snow = j >= skirt + 2 && j < sides - skirt - 2;
      quad(m, d, c, n, snow ? [0.88, 0.95, 0.99, 4] : [0.32, 0.55, 0.67, 1]);
    }
  }
  function hangIcicles(tri, quad, cave, falling) {
    const rng = RNG(Math.round(cave.phase * 9301) ^ Math.round(cave.start));
    const between = (a, b) => lerp(a, b, rng());
    for (let s = cave.start + 1.1; s < cave.end - 2; s += between(3.8, 7.8)) {
      if (falling.some(ice => Math.abs(ice.s - s) < 1.8)) continue;
      const angle = between(0.67, 1.38), side = rng() < 0.5 ? -1 : 1;
      const count = 2 + Math.floor(rng() * 4);
      for (let i = 0; i < count; i++) {
        const f = Expedition.frame(cave, clamp(s + between(-1.4, 1.4), cave.start, cave.end));
        const a = angle + between(-0.16, 0.16);
        const [x, roof, z] = Expedition.arch(f, side > 0 ? a : PI - a);
        const length = Math.min(between(0.65, 3.6), roof - ground(x, f.s) - 2.52);
        if (length > 0.25) makeIcicle(tri, quad, [x, roof + 0.07, z], between(0.12, 0.42), length, Math.floor(rng() * 1e9));
      }
    }
  }
  function makeBlock(tri, block) {
    const { faces, paint } = Expedition.blockSurface(block), normals = new Map();
    const planes = faces.map(({ p: [a, b, c] }) => {
      const n = v3.cross(v3.sub(b, a), v3.sub(c, a));
      for (const p of [a, b, c]) normals.set(p, v3.add(normals.get(p) || [0, 0, 0], n));
      return v3.norm(n);
    });
    for (const [p, n] of normals) normals.set(p, v3.norm(n));
    faces.forEach(({ p: [a, b, c], layer }, i) => {
      const color = [a, b, c].map(p => {
        const tint = vnoise2(p[0] * 0.56, p[2] * 0.61, block.seed), snow = paint.get(p) || 0;
        return [0.29 + 0.13 * tint + snow * 0.17, 0.52 + 0.14 * tint + snow * 0.19,
          0.64 + 0.13 * tint + snow * 0.17, 6 + snow];
      });
      const rounded = layer >= 3 ? 0.78 : block.shape === 'crag' ? 0.26 : 0.54;
      const faceNormals = [a, b, c].map(p => v3.norm(v3.lerp(planes[i], normals.get(p), rounded)));
      tri(a, b, c, color, faceNormals);
    });
  }
  function makeCourse(seg) {
    const { cave, ice = [], jumps = [] } = seg.expedition || {};
    const blocks = race ? Rings.iceBlocks(seg) : seg.expedition.blocks || [];
    if (!cave && !blocks.length && !jumps.some(Expedition.highJump) && (race || seg.idx !== 0)) return null;
    const lights = cave ? caveFixtures(cave) : [];
    const body = mesh((tri, quad) => {
      if (cave) {
        caveShell(quad, cave);
        hangIcicles(tri, quad, cave, ice);
        for (const { s, x, y } of lights) {
          const plate = (dx, dz, dy) => [x + dx, y + dy, -s + dz];
          quad(plate(-0.61, -0.20, 0.08), plate(0.61, -0.20, 0.08), plate(0.61, 0.20, 0.08), plate(-0.61, 0.20, 0.08), [0.11, 0.16, 0.19, 0]);
          quad(plate(-0.51, -0.13, 0), plate(0.51, -0.13, 0), plate(0.51, 0.13, 0), plate(-0.51, 0.13, 0), [1.63, 1.73, 1.80, 5]);
          for (const dx of [-0.48, 0.48]) quad(plate(dx - 0.035, 0, 0.08), plate(dx + 0.035, 0, 0.08),
            plate(dx + 0.035, 0, 0.55), plate(dx - 0.035, 0, 0.55), [0.14, 0.18, 0.20, 0]);
        }
      }
      for (const block of blocks) makeBlock(tri, block);
      const flags = race ? [] : seg.idx === 0 ? [83, 104, 112].map(s => [s, 0, 6.5]) :
        seg.idx === 1 ? blocks.map(b => [b.s - 14, b.x, b.halfWidth + 1.9]) : [];
      if (cave) flags.push([cave.start - 6, Expedition.center(cave, cave.start), 5.0]);
      for (const jump of jumps) if (Expedition.highJump(jump)) flags.push([jump.s - 13, jump.u, jump.wid * 0.43]);
      for (const [s, center, spread] of flags) for (const side of [-1, 1]) {
        const x = center + side * spread, y = ground(x, s) - 0.20, z = -s;
        quad([x - 0.07, y, z], [x + 0.07, y, z], [x + 0.07, y + 3, z], [x - 0.07, y + 3, z], pale);
        tri([x, y + 2.96, z + 0.04], [x + side * 0.84, y + 2.51, z - 0.13], [x, y + 2.1, z + 0.04], orange);
      }
    });
    return { body, cave, air: cave && caveAir(cave, lights) };
  }
  function caveAir(cave, lights) {
    return mesh((tri) => {
      const surface = (a, b, c, d, kind, strength) => {
        const uv = (u, v) => [u, v, kind, strength];
        tri(a, b, c, [uv(0, 0), uv(1, 0), uv(1, 1)]);
        tri(a, c, d, [uv(0, 0), uv(1, 1), uv(0, 1)]);
      };
      for (const { s, x, y } of lights) {
        const z = -s, floor = ground(x, s);
        for (const a of [0, PI / 2]) {
          const point = (r, h) => [x + r * Math.cos(a), h, z + r * Math.sin(a)];
          surface(point(-0.49, y - 0.04), point(0.49, y - 0.04), point(3.6, floor + 0.45), point(-3.6, floor + 0.45), 0, 0.54);
        }
        const at = (u, t) => {
          const px = u + Expedition.center(cave, s + t);
          return [px, ground(px, s + t) + 0.085, z - t];
        };
        const grid = 6;
        for (let i = 0; i < grid; i++) for (let j = 0; j < grid; j++) {
          const a = i / grid, b = (i + 1) / grid, c = j / grid, d = (j + 1) / grid;
          const uv = (u, v) => [u, v, 3, 0.48];
          const p = (u, v) => at((u - 0.5) * 13, (v - 0.5) * 15);
          tri(p(a, c), p(b, c), p(b, d), [uv(a, c), uv(b, c), uv(b, d)]);
          tri(p(a, c), p(b, d), p(a, d), [uv(a, c), uv(b, d), uv(a, d)]);
        }
      }
      const sheets = cave.chamber > 0.8 ? [[0.32, -1], [0.72, 1]] : [[0.56, 1]];
      for (const [t, side] of sheets) {
        const s = lerp(cave.start, cave.end, t), z = -s;
        const [x, roof] = Expedition.arch(Expedition.frame(cave, s), side > 0 ? 0.82 : PI - 0.82);
        const floor = ground(x, s), top = roof + 0.03;
        for (let i = 0; i < 3; i++) {
          const w = 1.85 + 0.39 * i, xx = x - 0.14 * i * side, zz = z + 0.28 * i;
          surface([xx, top - i * 0.38, zz - w * 0.74], [xx, top - i * 0.30, zz + w * 0.72],
            [xx - side * 0.42, floor + 0.04, zz + w], [xx - side * 0.65, floor + 0.05, zz - w], 1, 0.69 - i * 0.13);
        }
        for (const a of [0, PI * 0.38, PI * 0.75]) {
          const p = (r, y) => [x - side * 0.55 + r * Math.sin(a), y, z + r * Math.cos(a)];
          surface(p(-3.4, floor + 2.2), p(3.4, floor + 2.2), p(3.4, floor + 0.12), p(-3.4, floor + 0.12), 2, 0.78);
        }
      }
    });
  }
  function warningMesh(ice) {
    return mesh((tri, quad) => {
      const at = (angle, r) => {
        const x = ice.x + r * Math.cos(angle), s = ice.s + r * Math.sin(angle);
        return [x, ground(x, s) + 0.075, -s];
      };
      for (let j = 0; j < 20; j++) {
        const a = TAU * j / 20, b = TAU * (j + 1) / 20;
        quad(at(a, 1.68), at(b, 1.68), at(b, 1.42), at(a, 1.42), [1, 0.15, 0.045, 2]);
      }
    });
  }
  const canopySides = 24;
  function canopyPoint(r, side) {
    const a = TAU * side / canopySides;
    return [Math.cos(a) * r * 3.35, 3.06 + 1.36 * Math.sqrt(1 - r * r) + 0.06 * Math.cos(a * 8) * r, Math.sin(a) * r * 2.25];
  }
  function makeCanopy(tri, quad) {
    const rings = 5;
    for (let j = 0; j < canopySides; j++) {
      const color = j % 8 < 5 ? orange : pale;
      tri(canopyPoint(0, j), canopyPoint(1 / rings, j), canopyPoint(1 / rings, j + 1), color);
      for (let i = 1; i < rings; i++) {
        const a = i / rings, b = (i + 1) / rings;
        quad(canopyPoint(a, j), canopyPoint(b, j), canopyPoint(b, j + 1), canopyPoint(a, j + 1), color);
      }
    }
  }
  const cordColor = [0.43, 0.28, 0.14, 0];
  const cordSides = [[7, 10, 14, 17], [1, 4, 20, 23]];
  function makeCords(quad, center, inflation, joints) {
    const across = v3.sub(joints.shR, joints.shL), up = v3.sub(joints.neck, joints.chest);
    const back = v3.norm(v3.cross(across, up));
    const shoulders = [joints.shL, joints.shR];
    for (let i = 0; i < shoulders.length; i++) {
      // Start within the posed shoulder strap and use the exact rim positions used by the cloth mesh.
      const strap = v3.lerp(shoulders[i], joints.neck, 0.43);
      const anchor = Skier.toWorld(v3.mad(strap, back, 0.04));
      for (const side of cordSides[i]) {
        const rim = v3.mad(center, canopyPoint(1, side), inflation);
        const axis = v3.norm(v3.sub(rim, anchor));
        const across = v3.norm(v3.cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
        const other = v3.cross(across, axis);
        const radius = 0.015 * smooth(0.035, 0.30, inflation);
        const offsets = [across, other, v3.mul(across, -1), v3.mul(other, -1)];
        for (let j = 0; j < offsets.length; j++) {
          const a = offsets[j], b = offsets[(j + 1) % offsets.length];
          quad(v3.mad(anchor, a, radius), v3.mad(rim, a, radius),
            v3.mad(rim, b, radius), v3.mad(anchor, b, radius), cordColor);
        }
      }
    }
  }

  function init(device) {
    gfx = device;
    const buffers = [{ attrs: [['pos', 'vec3f'], ['nrm', 'vec3f'], ['col', 'vec4f']] }];
    const uniforms = { off: 'vec4f', scale: 'vec4f', lamp: 'vec4f' };
    pipe = gfx.pipeline({
      name: 'expeditionMesh', lib: [SL.common, SL.hash, SL.noise, SL.fog], buffers, uniforms,
      textures: { tSky: '2d' }, cull: 'none',
      varyings: { wp: 'vec3f', n: 'vec3f', col: 'vec4f', detail: 'vec3f' },
      vs: 'fn vert(a: VIn) -> VOut { var v: VOut; v.detail = a.pos * M.scale.xyz; v.wp = v.detail + M.off.xyz; v.n = a.nrm / M.scale.xyz; v.col = a.col; v.clip = U.viewProj * vec4f(v.wp, 1.0); return v; }',
      fs: `fn frag(v: VOut) -> FOut {
        var o: FOut;
        let N: vec3f = normalize(v.n);
        let V: vec3f = normalize(U.camPos.xyz - v.wp);
        let px: vec3f = v.detail;
        let exposure: f32 = max(U.ambSky.w, 0.001);
        let rim: f32 = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.9);
        let outdoor: vec3f = U.ambSky.rgb * 1.28 + U.sunCol.rgb * (0.2 + 0.59 * abs(dot(N, U.sunDir.xyz)));
        let floe: bool = v.col.a > 5.5;
        var lit: vec3f = v.col.rgb * outdoor;
        if (floe || (v.col.a > 0.5 && v.col.a < 1.5) || (v.col.a > 2.5 && v.col.a < 3.5)) {
          let flow: f32 = vnoise3(px * vec3f(0.27, 0.54, 0.30));
          let grain: f32 = vnoise3(px * vec3f(1.6, 1.2, 1.06));
          let layer: f32 = 0.5 + 0.5 * sin(px.y * 4.7 + px.z * 0.57 + px.x * 0.69 + flow * 11.0 + grain * 1.3);
          let seam: f32 = pow(layer, 19.0) * smoothstep(0.30, 0.82, grain + flow * 0.25);
          let frost: f32 = smoothstep(0.57, 0.89, grain) * smoothstep(0.32, 0.88, flow);
          let body: f32 = 0.47 + 0.72 * flow + 0.17 * layer;
          if (floe || v.col.a < 1.5) {
            lit = v.col.rgb * (outdoor * (0.73 + 0.24 * rim) + vec3f(0.035, 0.09, 0.12) / exposure) * body;
            lit += vec3f(0.34, 0.48, 0.53) * (seam * 0.15 + rim * 0.14 + frost * 0.17) / exposure;
            if (floe) {
              let drifts: f32 = smoothstep(0.30, 0.77, v.col.a - 6.0 + (grain - 0.5) * 0.37);
              let snow: vec3f = vec3f(0.91, 0.96, 0.99) * outdoor * (0.77 + 0.21 * flow + 0.16 * max(0.0, N.y));
              lit = mix(lit, snow, drifts);
            }
          } else {
            let fromFixture: f32 = fract((v.wp.z - M.lamp.x) / ${lampSpacing}.0 + 0.5) - 0.5;
            let lamp: f32 = exp(-abs(fromFixture) * 4.9);
            let inLight: f32 = 0.72 * exp(-abs(M.lamp.y - v.wp.z) * 0.105);
            let outLight: f32 = exp(-abs(v.wp.z - M.lamp.z) * 0.088);
            let portal: f32 = max(inLight, outLight) * M.lamp.w;
            let H: vec3f = normalize(V + normalize(vec3f(N.x * 0.76, 0.53, -fromFixture * 1.80)));
            let sheen: f32 = pow(max(0.0, dot(N, H)), 17.0) * (0.32 + 0.68 * grain);
            let scatter: vec3f = vec3f(0.043, 0.081, 0.131) + vec3f(0.24, 0.42, 0.48) * portal + vec3f(0.12, 0.21, 0.27) * lamp;
            lit = v.col.rgb * scatter * body / exposure;
            lit += vec3f(0.28, 0.59, 0.76) * (rim * (0.044 + 0.12 * portal) + (0.13 * seam + 0.28 * sheen + 0.072 * frost) * (portal + lamp)) / exposure;
            if (v.col.a > 3.1) { lit += vec3f(0.18, 0.40, 0.49) * (0.035 + 0.16 * rim) * (lamp + portal + 0.24) / exposure; }
          }
        }
        if (v.col.a > 1.5 && v.col.a < 2.5) { lit = v.col.rgb * M.scale.w / exposure; }
        if (v.col.a > 3.5 && v.col.a < 4.5) {
          let packed: f32 = vnoise3(px * vec3f(2.8, 2.3, 2.8));
          lit *= (0.82 + 0.24 * packed) * (0.70 + 0.30 * abs(N.y));
        }
        if (v.col.a > 4.5 && !floe) { lit = v.col.rgb / exposure; }
        o.color = vec4f(applyFog(lit, v.wp), 1.0); return o;
      }`,
    });
    shadow = gfx.pipeline({
      name: 'expeditionShadow', lib: [SL.common], buffers, uniforms: { off: 'vec4f' }, textures: {},
      colorFormat: null, cull: 'none', depthBias: 1, depthBiasSlope: 1,
      varyings: {},
      vs: 'fn vert(a: VIn) -> VOut { var v: VOut; v.clip = U.shadowVP * vec4f(a.pos + M.off.xyz, 1.0); return v; }', fs: null,
    });
    mistTex = gfx.texture({ w: 48, h: 48, format: 'r8', filter: 'linear',
      data: base64Bytes(mistMask) });
    fx = gfx.pipeline({
      name: 'expeditionCaveAir', lib: [SL.common, SL.hash, SL.noise], buffers,
      uniforms: { off: 'vec4f', detail: 'vec4f' }, textures: { tMist: '2d' },
      varyings: { wp: 'vec3f', uv: 'vec4f' }, cull: 'none', depthWrite: false, blend: 'premul',
      vs: 'fn vert(a: VIn) -> VOut { var v: VOut; v.wp = a.pos + M.off.xyz; v.uv = a.col; v.clip = U.viewProj * vec4f(v.wp, 1.0); return v; }',
      fs: `fn frag(v: VOut) -> FOut {
        var o: FOut;
        let uv: vec2f = v.uv.xy;
        let clock: f32 = U.camPos.w;
        let kind: f32 = v.uv.z;
        let fade: f32 = 1.0 - smoothstep(35.0, 105.0, length(U.camPos.xyz - v.wp));
        let edge: f32 = exp(-9.0 * (uv.x - 0.5) * (uv.x - 0.5)) * smoothstep(0.0, 0.12, min(uv.x, 1.0 - uv.x));
        let flow: f32 = uv.y - clock * 1.16;
        var a: f32 = 0.0;
        var tint: vec3f = vec3f(0.82, 0.89, 0.96);
        if (kind < 0.5) {
          let haze: f32 = vnoise3(v.wp * 0.32 + vec3f(clock * 0.24, 0.0, 0.0));
          a = edge * (1.0 - uv.y) * (0.36 + 0.55 * haze) * 0.19;
          tint = vec3f(0.73, 0.87, 0.99);
        } else if (kind < 1.5 && M.detail.x > 0.0) {
          let bend: f32 = vnoise2(vec2f(uv.x * 7.0, flow * 2.6)) * 0.024;
          let rill: f32 = vnoise2(vec2f((uv.x + bend) * 76.0, flow * 2.2));
          let ripple: f32 = vnoise2(vec2f(uv.x * 27.0, flow * 12.7));
          let foam: f32 = smoothstep(0.43, 0.92, rill * 0.74 + ripple * 0.29) * smoothstep(0.60, 1.0, uv.y);
          let glint: f32 = pow(rill, 3.0) * mix(0.52, 1.0, ripple);
          a = edge * (0.12 + 0.43 * glint + 0.24 * foam) * M.detail.x;
          tint = mix(vec3f(0.28, 0.56, 0.69), vec3f(0.91, 0.97, 1.0), glint + foam * 0.4);
        } else if (kind < 2.5 && kind > 1.5 && M.detail.x > 0.0) {
          let shift: f32 = sin(clock * 0.9 + v.wp.z * 0.11) * 0.09;
          let u2: vec2f = (uv - vec2f(0.5)) * vec2f(1.16, 0.96) + vec2f(0.5 + shift, 0.48);
          let plume: f32 = texLod(tMist, clamp(u2, vec2f(0.0), vec2f(1.0)), 0.0).r;
          a = plume * edge * smoothstep(0.0, 0.29, uv.y) * 0.32 * M.detail.x;
        } else if (kind > 2.5) {
          let p: vec2f = (uv - vec2f(0.5)) * 2.0;
          a = pow(max(0.0, 1.0 - dot(p, p)), 2.3) * 0.35;
          tint = vec3f(0.59, 0.74, 0.84);
        }
        a = min(0.86, a * v.uv.w * fade);
        o.color = vec4f(tint * a / max(0.001, U.ambSky.w), a);
        return o;
      }`,
    });
    jetPipe = gfx.pipeline({
      name: 'packJet', topology: 'strip', cull: 'none', depthWrite: false, blend: 'premul',
      buffers: [], uniforms: { mount: 'mat4x4f', nozzle: 'vec4f', strength: 'vec4f' }, varyings: { uv: 'vec2f' },
      vs: `fn vert(a: VIn) -> VOut {
        var v: VOut;
        let t: f32 = f32((a.vid >> 1u) & 1u);
        let u: f32 = f32(a.vid & 1u) * 2.0 - 1.0;
        let side: f32 = f32(a.iid & 1u) * 2.0 - 1.0;
        let across: vec3f = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.91, 0.41), a.iid >= 2u);
        let length: f32 = 0.4 + M.strength.x * (0.65 + 0.07 * sin(U.camPos.w * 48.0 + side));
        let tip: vec3f = M.nozzle.xyz + vec3f(side * M.nozzle.w, 0.0, 0.0);
        let p: vec3f = tip + t * length * vec3f(side * 0.13, -0.41, 0.91) + across * u * (0.048 + 0.079 * t);
        v.clip = U.viewProj * M.mount * vec4f(p, 1.0);
        v.uv = vec2f(u, t);
        return v;
      }`,
      fs: `fn frag(v: VOut) -> FOut {
        var o: FOut;
        let width: f32 = abs(v.uv.x);
        let t: f32 = v.uv.y;
        let edge: f32 = (1.0 - smoothstep(0.16, 1.0, width)) * (1.0 - smoothstep(0.23, 1.0, t));
        let core: f32 = (1.0 - smoothstep(0.0, 0.40, width)) * (1.0 - smoothstep(0.08, 0.66, t));
        let opacity: f32 = edge * M.strength.x * (0.72 + 0.16 * sin(t * 24.0 - U.camPos.w * 66.0));
        let tint: vec3f = mix(vec3f(0.04, 0.37, 0.68), vec3f(0.66, 1.23, 1.54), core);
        o.color = vec4f(tint * opacity / max(0.001, U.ambSky.w), opacity);
        return o;
      }`,
    });
    icicleMeshes = [19, 38, 73].map(seed => mesh((tri, quad) => makeIcicle(tri, quad, [0, 0, 0], 1, 1, seed)));
    shardMesh = mesh((tri, quad) => {
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4, r = 0.26 + i * 0.14;
        makeIcicle(tri, quad, [Math.cos(a) * r, -0.21, Math.sin(a) * r],
          0.15 + i % 3 * 0.12, 0.35 + i % 4 * 0.18, 51 + i * 13, 1);
      }
    });
    canopyMesh = mesh(makeCanopy);
    return [pipe, shadow, fx, jetPipe];
  }
  function prepare(R) {
    const raceIce = !Course.expedition && Rings.iceCourse();
    if (revision !== Course.segs || raceIce !== race) {
      for (const entry of courseMeshes.values()) release(entry);
      for (const warning of warnings.values()) gfx.destroyBuffer(warning.vb);
      revision = Course.segs; race = raceIce; band = NaN; visible = []; courseMeshes.clear(); warnings.clear();
    }
    if (!(Course.expedition || race) || !pipe) return false;
    const s = -R.cam.pos[2], next = Math.floor(s / 72);
    if (band !== next) {
      band = next;
      const segments = Expedition.nearby(s, 133, 240);
      const active = new Set(segments.map(seg => seg.idx));
      for (const [idx, entry] of courseMeshes) if (!active.has(idx)) { release(entry); courseMeshes.delete(idx); }
      for (const [distance, warning] of warnings) if (Math.abs(distance - s) > 130) {
        gfx.destroyBuffer(warning.vb); warnings.delete(distance);
      }
      visible = segments.map(seg => {
        if (!courseMeshes.has(seg.idx)) courseMeshes.set(seg.idx, makeCourse(seg));
        return courseMeshes.get(seg.idx);
      }).filter(Boolean);
    }
    return true;
  }
  function release(entry) {
    if (!entry) return;
    gfx.destroyBuffer(entry.body.vb);
    if (entry.air) gfx.destroyBuffer(entry.air.vb);
  }
  const unit = [1, 1, 1, 1];
  const offset = (origin, x = 0, y = 0, z = 0) => [x - origin[0], y - origin[1], z - origin[2], 0];
  function drawShadow(R) {
    if (prepare(R)) for (const { body } of visible) {
      gfx.draw(shadow, { u: { off: offset(R.origin) }, vb: [body.vb], count: body.count });
    }
  }
  function draw(R) {
    if (!prepare(R)) return;
    const origin = R.origin;
    const render = (m, off, scale = unit, cave) => {
      const mouth = cave ? -cave.start - origin[2] : 0;
      const lamp = cave ? [mouth - firstLamp, mouth, -cave.end - origin[2], 1 - 0.8 * Sky.night] : [0, 0, 0, 0];
      gfx.draw(pipe, { u: { off, scale, lamp }, tex: { tSky: Sky.lut }, vb: [m.vb], count: m.count });
    };
    for (const { body, cave } of visible) render(body, offset(origin), unit, cave);
    const run = AdventureRun.state;
    for (let i = 0; i < run.ice.length; i++) {
      const ice = run.ice[i], z = -ice.s;
      if (Math.abs(R.cam.pos[2] - z) > 85 || ice.phase === 'gone') continue;
      if (ice.phase === 'broken') render(shardMesh, offset(origin, ice.x, ice.ground, z), [ice.radius, ice.radius, ice.radius, 1]);
      else {
        const jiggle = ice.phase === 'warning' ? 0.08 * Math.sin(ice.time * 68) : 0;
        const model = icicleMeshes[Math.floor(ice.s) % icicleMeshes.length];
        render(model, offset(origin, ice.x + jiggle, ice.roof + 0.06 - ice.fall, z), [ice.radius, ice.length, ice.radius, 1], ice.cave);
      }
      if (ice.phase === 'warning' || ice.phase === 'falling') {
        const flash = 0.68 + 0.32 * Math.sin(ice.time * 16);
        if (!warnings.has(ice.s)) warnings.set(ice.s, warningMesh(ice));
        render(warnings.get(ice.s), offset(origin), [1, 1, 1, flash]);
      }
    }
    const joints = Skier.world.J;
    if (run.canopy > 0.035 && Game.mode !== 'title' && joints) {
      const p = Game.root.pos, k = run.canopy;
      const center = offset(origin, p[0] + Math.sin(App.t * 3) * 0.13, p[1] + 1.30, p[2]);
      render(canopyMesh, center, [k, k, k, 1]);
      cordMesh = mesh((tri, quad) => makeCords(quad, center, k, joints), cordMesh);
      render(cordMesh, [0, 0, 0, 0]);
    }
  }
  function drawAir(R) {
    if (!prepare(R)) return;
    const detail = Variants.val.waterfx === 'a' ? 0 : Variants.val.waterfx === 'c' ? 1.65 : 1;
    for (const { air } of visible) if (air) {
      gfx.draw(fx, { u: { off: offset(R.origin), detail: [detail, 0, 0, 0] }, tex: { tMist: mistTex }, vb: [air.vb], count: air.count });
    }
  }
  function drawPackJet(mount, strength) {
    if (!jetPipe || strength <= 0.01) return;
    const [x, y, z, w, h, d] = Skier.PACK.box;
    gfx.draw(jetPipe, { u: { mount, nozzle: [x, y - h * 0.79, z + d + 0.015, w * 0.77],
      strength: [strength, 0, 0, 0] }, count: 4, instances: 4 });
  }
  function drawJet() {
    const strength = Game.mode === 'replay' ? Replay.thrust() : Game.mode === 'run' || Game.mode === 'hold' ? AdventureRun.thrust() : 0;
    const { root, chest } = Skier.world;
    if (strength > 0 && root && chest) drawPackJet(m4.mul(root, chest), strength);
  }
  function exhaust(dt) {
    const thrust = Game.mode === 'replay' ? Replay.thrust() : Game.mode === 'run' ? AdventureRun.thrust() : 0;
    const jet = Math.max(Game.mode === 'run' ? AdventureRun.jet() : 0, thrust), chest = Skier.world.chest;
    if (jet <= 0 || !chest) { jetTimer = 0; return; }
    jetTimer -= dt;
    if (jetTimer > 0) return;
    jetTimer += thrust > 0 ? 0.032 : 0.044;
    const [x, y, z, w, h, d] = Skier.PACK.box;
    const [fx, , fz] = Game.root.fwd, back = v3.norm([-fx, 0, -fz]);
    const velocity = v3.mad(v3.mul(back, 4.8 + 4.2 * thrust), Game.s.v, 0.52);
    velocity[1] = Math.min(-0.8, velocity[1] - 2.0);
    for (const side of [-1, 1]) {
      const nozzle = m4.tp(chest, [x + side * w * 0.77, y - h * 0.79, z + d * 0.82]);
      const position = v3.add(Skier.toWorld(nozzle), Render.origin);
      Spray.breath(App.t, position, velocity, (3.8 + 0.8 * thrust) * jet);
    }
  }
  return { init, draw, drawShadow, drawAir, drawJet, drawPackJet, exhaust };
})();
