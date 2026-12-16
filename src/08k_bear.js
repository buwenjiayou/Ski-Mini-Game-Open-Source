// Brown bear in metres, resting on the sole plane and facing -Z.
// The large shoulder hump, short ears and heavy paws distinguish its silhouette.
const BearModel = (() => {
  const { ellipsoid, capsule, smin, smax } = sd;
  const fore = { root: [0.407, 1.07, -0.45], knee: [0.428, 0.62, -0.35], ankle: [0.433, 0.18, -0.61] };
  const hind = { root: [0.365, 0.94, 0.78], knee: [0.411, 0.56, 0.51], ankle: [0.423, 0.16, 0.69] };
  const eye = { center: [0.233, 1.368, -1.454], radii: [0.037, 0.026, 0.032] };
  function coat(x, y, z) {
    const u = Math.abs(x);
    const belly = ellipsoid(x, y, z, 0, 1.07, 0.16, 0.56, 0.57, 0.95);
    const rump = ellipsoid(x, y, z, 0, 1.06, 0.70, 0.53, 0.61, 0.65);
    const chest = ellipsoid(x, y, z, 0, 1.20, -0.45, 0.59, 0.63, 0.63);
    const shoulders = ellipsoid(x, y, z, 0, 1.49, -0.39, 0.51, 0.43, 0.57);
    let d = smin(smin(belly, rump, 0.27), smin(chest, shoulders, 0.25), 0.27);
    d = smin(d, ellipsoid(x, y, z, 0, 1.22, -0.84, 0.45, 0.46, 0.48), 0.20);
    d = smin(d, ellipsoid(x, y, z, 0, 1.30, -1.15, 0.37, 0.355, 0.41), 0.15);
    d = smin(d, ellipsoid(u, y, z, 0.228, 1.17, -1.29, 0.142, 0.205, 0.237), 0.12);
    d = smin(d, ellipsoid(x, y, z, 0, 1.227, -1.435, 0.224, 0.168, 0.247), 0.13);
    d = smin(d, ellipsoid(x, y, z, 0, 1.163, -1.555, 0.202, 0.113, 0.176), 0.08);
    // A shallow socket leaves a heavy brow above each eye.
    const socket = ellipsoid(u, y, z, ...eye.center, 0.059, 0.036, 0.069);
    d = smax(d, -socket, 0.028);
    const ear = ellipsoid(u, y, z, 0.292, 1.57, -1.075, 0.144, 0.153, 0.086);
    const cup = ellipsoid(u, y, z, 0.316, 1.591, -1.146, 0.095, 0.099, 0.056);
    d = smin(d, smax(ear, -cup, 0.021), 0.072);
    const upperFore = capsule(u, y, z, ...fore.root, ...fore.knee, 0.237, 0.167);
    const lowerFore = capsule(u, y, z, ...fore.knee, ...fore.ankle, 0.167, 0.137);
    const forePaw = sd.rbox(u, y, z, 0.433, 0.115, -0.689, 0.167, 0.115, 0.252, 0.091);
    const thigh = ellipsoid(u, y, z, 0.362, 0.86, 0.71, 0.25, 0.43, 0.34);
    const upperHind = capsule(u, y, z, ...hind.root, ...hind.knee, 0.207, 0.152);
    const lowerHind = capsule(u, y, z, ...hind.knee, ...hind.ankle, 0.154, 0.124);
    const hindPaw = sd.rbox(u, y, z, 0.423, 0.104, 0.604, 0.151, 0.104, 0.214, 0.08);
    d = smin(d, smin(smin(upperFore, lowerFore, 0.085), forePaw, 0.094), 0.171);
    d = smin(d, smin(smin(smin(thigh, upperHind, 0.115), lowerHind, 0.086), hindPaw, 0.08), 0.17);
    d = smin(d, ellipsoid(x, y, z, 0, 1.08, 1.29, 0.128, 0.122, 0.137), 0.087);
    const fur = smooth(-1.65, -1.30, z) * smooth(0.14, 0.49, y);
    return d + 0.009 * fur * Math.sin(x * 95 + y * 32) * Math.sin(z * 63 - y * 26);
  }

  // Vertex channels hold material, ambient occlusion, jaw weight and guard-hair coverage.
  function paintCoat(x, y, z, nx, ny, nz, out) {
    const belly = smooth(0.56, 0.99, y) * smooth(0.02, -0.60, ny) * smooth(0.52, 0.23, Math.abs(x));
    out[1] = 1 - 0.38 * belly;
  }

  function guardHairs(builder, surface) {
    const random = RNG(6841);
    for (let i = 0; i < surface.verts.length; i += 10) {
      const [x, y, z, nx, ny, nz] = surface.verts.subarray(i, i + 6);
      const density = smooth(0.33, 1.28, y) * smooth(-1.58, -0.77, z);
      if (random() > density * 0.31 || ny < -0.65) continue;
      const p = [x, y, z], normal = [nx, ny, nz];
      const groom = [x * 0.6, -0.78 + 0.53 * ny, 0.43 - z * 0.11];
      const tangent = v3.norm(v3.sub(groom, v3.mul(normal, v3.dot(groom, normal))));
      const width = lerp(0.0035, 0.009, random());
      const cross = v3.mul(v3.cross(normal, tangent), width);
      const root = v3.mad(p, normal, -0.018);
      const curl = v3.mad(v3.mul(tangent, lerp(0.031, 0.083, random())), normal, lerp(0.013, 0.035, random()));
      const attr = [0, surface.verts[i + 7], 0, 1];
      const a = builder.vert(v3.sub(root, cross), normal, attr);
      const b = builder.vert(v3.add(root, cross), normal, attr);
      const c = builder.vert(v3.add(p, curl), normal, attr);
      builder.tri(a, b, c);
      builder.tri(c, b, a);
    }
  }

  function build() {
    const mesh = meshBuilder();
    const coatMesh = meshSDF(coat, [-0.77, -0.06, -1.79], [0.77, 2.01, 1.49], 0.041,
      { attr: paintCoat, repair: true });
    mesh.merge(coatMesh);
    guardHairs(mesh, coatMesh);
    function part(shape, bounds, cell, material, jaw = 0, ambient = 1) {
      mesh.merge(meshSDF(shape, ...bounds, cell, {
        attr(x, y, z, nx, ny, nz, out) {
          out[0] = material;
          out[1] = ambient;
          out[2] = jaw;
        },
      }));
    }
    part((x, y, z) => ellipsoid(x, y, z, 0, 1.055, -1.489, 0.184, 0.076, 0.218),
      [[-0.21, 0.95, -1.74], [0.21, 1.16, -1.24]], 0.019, 1, 1);
    part((x, y, z) => {
      const nose = ellipsoid(x, y, z, 0, 1.189, -1.701, 0.130, 0.070, 0.074);
      const nostril = ellipsoid(Math.abs(x), y, z, 0.065, 1.169, -1.763, 0.035, 0.018, 0.026);
      return smax(nose, -nostril, 0.009);
    }, [[-0.16, 1.09, -1.80], [0.16, 1.29, -1.61]], 0.012, 2);
    for (const side of [-1, 1]) {
      const [eyeX, eyeY, eyeZ] = [side * eye.center[0], eye.center[1], eye.center[2]];
      part((x, y, z) => ellipsoid(x, y, z, eyeX, eyeY, eyeZ, ...eye.radii),
        [[eyeX - 0.046, eyeY - 0.035, eyeZ - 0.041], [eyeX + 0.046, eyeY + 0.035, eyeZ + 0.041]], 0.005, 3);
      const toothX = side * 0.135;
      part((x, y, z) => capsule(x, y, z, toothX, 1.116, -1.605, toothX * 0.94, 1.038, -1.593, 0.021, 0.006),
        [[toothX - 0.035, 1.02, -1.64], [toothX + 0.035, 1.15, -1.56]], 0.008, 4, 0, 0.56);
    }
    return mesh.done();
  }

  return { build, fore, hind, eye };
})();

Par.jobs.bearMesh = BearModel.build;
