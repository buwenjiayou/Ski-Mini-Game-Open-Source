const ChaseScene = (() => {
  let gfx, mesh, material, shadow, pose, poseFrame = -1;
  const attributes = [{ attrs: [['pos', 'vec3f'], ['normal', 'vec3f'], ['appearance', 'vec4f']] }];
  const uniforms = { world: 'mat4x4f' };
  for (const bone of BearMotion.bones) uniforms[bone] = 'mat4x4f';

  function init(device, bear = BearModel.build()) {
    gfx = device;
    poseFrame = -1;
    mesh = { vb: [gfx.buffer(bear.verts, 'vertex')], ib: gfx.buffer(bear.idx, 'index'), count: bear.ni };
    material = gfx.pipeline({ name: 'chaseBear', buffers: attributes, uniforms: { ...uniforms, captureFill: 'vec4f' }, cull: 'back',
      lib: [SL.common, SL.shadow, SL.fog, BEAR_POSE], textures: { tDetail: '2d', tShadow: 'shadow', tSky: '2d' },
      varyings: { wp: 'vec3f', n: 'vec3f', local: 'vec3f', appearance: 'vec4f' }, vs: BEAR_VS, fs: BEAR_FS });
    shadow = gfx.pipeline({ name: 'chaseBearShadow', buffers: attributes, uniforms, cull: 'none', colorFormat: null,
      depthBias: 2, depthBiasSlope: 1.5, lib: [SL.common, BEAR_POSE], varyings: {}, textures: {},
      vs: 'fn vert(a: VIn) -> VOut { var v: VOut; v.clip = U.shadowVP * bearSkin(a.pos, vec4f(a.pos, 1.0), a.appearance.z); return v; }', fs: null });
    return [material, shadow];
  }
  function drawModel(pipe, R, tex) {
    if (!mesh || !ChaseRun.visible()) return;
    if (poseFrame !== R.frame) {
      const death = AdventureRun.state.death;
      if (death?.capture) {
        const bear = BearCapture.bearAt(death.capture, death.time);
        pose = BearMotion.solve(bear, R.origin, bear.mouth);
      } else {
        pose = BearMotion.solve(ChaseRun.state, R.origin, smooth(0, 0.56, ChaseRun.state.roar));
      }
      poseFrame = R.frame;
    }
    if (pipe === material) {
      // A soft bounce from the snow keeps the face and dark paws readable in a cave or at night.
      const fill = AdventureRun.state.death?.capture ? 0.60 * Math.max(R.caveShade, Sky.night) : 0;
      pose.captureFill = [fill, 0, 0, 0];
    }
    gfx.draw(pipe, { ...mesh, tex, u: pose });
  }
  const draw = R => drawModel(material, R, { tDetail: Tex.detail, tShadow: R.shadowTex, tSky: Sky.lut });
  const drawShadow = R => drawModel(shadow, R);
  return { init, draw, drawShadow };
})();

const BEAR_POSE = `
fn bearLeg(p: vec3f, v: vec4f, upper: mat4x4f, lower: mat4x4f, paw: mat4x4f, knee: f32, ankle: f32) -> vec4f {
  let shin: vec4f = mix(lower * v, upper * v, smoothstep(knee - 0.12, knee + 0.12, p.y));
  return mix(paw * v, shin, smoothstep(ankle - 0.04, ankle + 0.14, p.y));
}
fn bearSkin(p: vec3f, v: vec4f, jaw: f32) -> vec4f {
  let trunk: vec4f = mix(M.chest * v, M.hips * v, smoothstep(-0.39, 0.60, p.z));
  var skinned: vec4f = mix(mix(M.head * v, M.jaw * v, jaw), trunk, smoothstep(-1.18, -0.73, p.z));
  let innerLeg: f32 = smoothstep(0.30, 0.75, p.y);
  let side: f32 = smoothstep(mix(0.10, 0.23, innerLeg), mix(0.22, 0.42, innerLeg), abs(p.x));
  if (side > 0.0 && p.y < 1.04) {
    var leg: vec4f = skinned;
    var influence: f32 = 0.0;
    if (p.z < -0.12) {
      influence = (1.0 - smoothstep(-0.23, -0.12, p.z)) * (1.0 - smoothstep(0.64, 1.04, p.y));
      if (p.x < 0.0) { leg = bearLeg(p, v, M.foreLUpper, M.foreLLower, M.foreLPaw, 0.62, 0.18); }
      else { leg = bearLeg(p, v, M.foreRUpper, M.foreRLower, M.foreRPaw, 0.62, 0.18); }
    } else if (p.z > 0.22) {
      influence = smoothstep(0.22, 0.39, p.z) * (1.0 - smoothstep(0.60, 0.99, p.y));
      if (p.x < 0.0) { leg = bearLeg(p, v, M.hindLUpper, M.hindLLower, M.hindLPaw, 0.56, 0.16); }
      else { leg = bearLeg(p, v, M.hindRUpper, M.hindRLower, M.hindRPaw, 0.56, 0.16); }
    }
    skinned = mix(skinned, leg, side * influence);
  }
  return M.world * skinned;
}
`;
const BEAR_VS = `
fn vert(a: VIn) -> VOut { var v: VOut;
  v.wp = bearSkin(a.pos, vec4f(a.pos, 1.0), a.appearance.z).xyz;
  v.n = bearSkin(a.pos, vec4f(a.normal, 0.0), a.appearance.z).xyz;
  v.local = a.pos; v.appearance = a.appearance;
  v.clip = U.viewProj * vec4f(v.wp, 1.0);
  return v;
}
`;
const BEAR_FS = `
fn frag(v: VOut) -> FOut { var o: FOut;
  let p: vec3f = v.local;
  let depth: f32 = length(U.camPos.xyz - v.wp);
  let materialId: f32 = v.appearance.x;
  let mane: f32 = smoothstep(0.91, 1.81, p.y) * (0.72 + 0.28 * smoothstep(0.93, -0.42, p.z));
  let boots: f32 = smoothstep(0.96, 0.24, p.y);
  let mask: f32 = smoothstep(-1.32, -1.66, p.z) * smoothstep(0.32, 0.135, abs(p.x));
  let cup: f32 = smoothstep(0.120, 0.042, length(vec3f(abs(p.x) - 0.315, p.y - 1.59, p.z + 1.148)));
  let u: f32 = p.z * 1.2 + p.y * (0.27 + 0.4 * mane);
  let w: f32 = p.y * 3.8 + abs(p.x) * 4.7 + p.z * 0.28;
  let locks: vec4f = tex(tDetail, vec2f(u * 0.92, w * 0.76));
  let hair: vec4f = tex(tDetail, vec2f(u * 4.5 + locks.x * 0.066, w * 5.2));
  let fibers: vec4f = tex(tDetail, vec2f(u * 9.0, w * 11.0 - hair.y * 0.031));
  let mottled: f32 = tex(tDetail, p.xz * 0.22 + p.yy * vec2f(0.14, 0.24)).z;
  let tips: f32 = smoothstep(0.49, 0.79, locks.z * 0.47 + hair.z * 0.53);
  let close: f32 = smoothstep(35.0, 8.0, depth);
  let muzzle: vec3f = vec3f(0.201, 0.150, 0.102);
  let saddle: vec3f = mix(vec3f(0.225, 0.143, 0.085), vec3f(0.254, 0.205, 0.166), mottled);
  var base: vec3f = mix(vec3f(0.135, 0.074, 0.040), saddle, mane);
  base = mix(base, vec3f(0.033, 0.024, 0.019), boots);
  base = mix(base, muzzle, mask);
  base = mix(base, vec3f(0.055, 0.032, 0.023), cup * 0.86);
  let guard: f32 = v.appearance.w;
  base *= (0.72 + 0.46 * locks.x) * (1.0 + close * (0.33 * (hair.z - 0.5) + 0.21 * (fibers.x - 0.5)));
  base += (mane * 0.055 + mask * 0.020) * (0.28 * guard + tips) * vec3f(1.0, 0.82, 0.63);
  var fur: f32 = 1.0;
  var gloss: f32 = 0.0;
  var eyeUV: vec2f = vec2f(0.0);
  if (materialId > 0.5 && materialId < 1.5) {
    let lip: f32 = smoothstep(1.033, 1.105, p.y);
    base = mix(muzzle * 0.49, vec3f(0.062, 0.022, 0.021), lip);
    fur = 1.0 - lip;
    gloss = 0.18 * lip;
  } else if (materialId > 1.5) {
    fur = 0.0;
    if (materialId < 2.5) {
      base = vec3f(0.015, 0.013, 0.012) * (0.75 + 0.45 * fibers.y);
      gloss = 0.62;
    } else if (materialId < 3.5) {
      eyeUV = (vec2f(abs(p.x), p.y) - vec2f(${BearModel.eye.center.slice(0, 2).join(', ')})) / vec2f(${BearModel.eye.radii.slice(0, 2).join(', ')});
      let irisR: f32 = length(eyeUV - vec2f(0.055, -0.018));
      let iris: f32 = (1.0 - smoothstep(0.73, 0.96, irisR)) * smoothstep(0.30, 0.45, irisR);
      let brown: vec3f = mix(vec3f(0.098, 0.051, 0.026), vec3f(0.064, 0.034, 0.022), smoothstep(-0.59, 0.45, eyeUV.y));
      base = mix(vec3f(0.011, 0.008, 0.007), brown, iris);
      gloss = 0.79;
    } else {
      base = vec3f(0.64, 0.54, 0.38);
      gloss = 0.19;
    }
  }
  let n: vec3f = normalize(v.n + (hair.xyz - 0.5) * close * fur * 0.12);
  let eyeDir: vec3f = normalize(U.camPos.xyz - v.wp);
  let sun: vec3f = U.sunDir.xyz;
  let wrapLight: f32 = saturate((dot(n, sun) + 0.26 * fur) / (1.0 + 0.26 * fur));
  let shade: f32 = shadowAt(v.wp + n * 0.05, 0.0009);
  let ambient: vec3f = U.ambSky.rgb * (0.85 + 0.58 * n.y) + U.ambGnd.rgb * 0.59 + twiLight(n);
  let view: f32 = saturate(dot(n, eyeDir));
  let rim: f32 = pow(1.0 - view, 2.9);
  let sunRim: f32 = saturate(dot(-eyeDir, sun));
  let sunSpec: f32 = pow(saturate(dot(n, normalize(sun + eyeDir))), mix(19.0, 78.0, gloss));
  var lit: vec3f = base * (ambient * v.appearance.y + U.sunCol.rgb * wrapLight * shade);
  let fill: f32 = M.captureFill.x * (0.30 + 0.70 * saturate(dot(n, eyeDir) + 0.25 * n.y));
  lit += base * vec3f(1.08, 1.0, 0.92) * fill;
  lit += fur * rim * (base * 0.73 + vec3f(0.059, 0.047, 0.034)) * (U.ambSky.rgb + U.sunCol.rgb * sunRim * shade);
  lit += vec3f(0.019, 0.026, 0.038) * rim * close;
  lit += U.sunCol.rgb * sunSpec * shade * (0.025 + 0.38 * gloss);
  lit += U.ambSky.rgb * (0.05 + rim * 0.13) * gloss;
  if (materialId > 2.5 && materialId < 3.5) {
    // Small reflections on the moist cornea, with the iris still visible below them.
    let lightDir: vec3f = normalize(vec3f(-0.38, 0.87, -0.31));
    let skyGlint: f32 = pow(saturate(dot(n, normalize(eyeDir + lightDir))), 108.0);
    let catchlight: f32 = 1.0 - smoothstep(0.065, 0.22, length(eyeUV - vec2f(0.20, 0.34)));
    let skyLevel: vec3f = U.ambSky.rgb + U.sunCol.rgb * shade * 0.20;
    lit += skyLevel * (0.60 * skyGlint + 0.98 * catchlight * smoothstep(0.22, 0.74, view));
  }
  lit += lampLight(v.wp) * base * saturate((dot(n, normalize(U.lamp.xyz - v.wp)) + 0.32) / 1.32);
  o.color = vec4f(applyFog(lit, v.wp), 1.0);
  return o;
}
`;
