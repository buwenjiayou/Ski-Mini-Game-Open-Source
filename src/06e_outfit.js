const Outfit = (() => {
  const storageSlot = 'coldsmoke.outfit.v1';
  const color = (zh, en, hex, rgb) => ({ zh, en, hex, rgb });
  const colors = {
    coat: [
      color('日出橙', 'Sunrise', '#fa8a2d', [0.95, 0.255, 0.026]),
      color('冰湖蓝', 'Glacier', '#29b8ed', [0.026, 0.42, 0.87]),
      color('莓果红', 'Berry', '#ec567c', [0.84, 0.08, 0.20]),
      color('松林绿', 'Pine', '#3bd38a', [0.038, 0.59, 0.24]),
      color('雪岩灰', 'Slate', '#62677b', [0.12, 0.14, 0.21]),
    ],
    helmet: [
      color('雪白', 'Snow', '#e7e7e1', [0.80, 0.80, 0.77]),
      color('炭黑', 'Carbon', '#3a4354', [0.045, 0.057, 0.09]),
      color('霜蓝', 'Frost', '#79d9f7', [0.18, 0.62, 0.90]),
      color('珊瑚', 'Coral', '#fa7866', [0.95, 0.20, 0.13]),
      color('紫晶', 'Amethyst', '#a687ef', [0.38, 0.25, 0.84]),
    ],
    skis: [
      color('雪线黄', 'Lemon', '#f7e449', [0.93, 0.78, 0.035]),
      color('极光青', 'Aurora', '#46e4d2', [0.055, 0.78, 0.64]),
      color('电光紫', 'Violet', '#af72f7', [0.44, 0.17, 0.95]),
      color('落日红', 'Ember', '#f45650', [0.91, 0.09, 0.08]),
      color('寒铁蓝', 'Steel', '#4ca8eb', [0.07, 0.39, 0.83]),
    ],
    pack: [
      color('玄武灰', 'Basalt', '#414955', [0.045, 0.055, 0.070]),
      color('燃橙', 'Ember', '#da672f', [0.63, 0.14, 0.04]),
      color('松针绿', 'Spruce', '#497c60', [0.074, 0.24, 0.13]),
      color('冰原蓝', 'Icefield', '#6fadd9', [0.14, 0.38, 0.63]),
      color('勃艮第红', 'Burgundy', '#87445b', [0.24, 0.058, 0.10]),
    ],
  };
  const patterns = [
    { zh: '原版', en: 'Classic' }, { zh: '山脊纹', en: 'Chevron' },
    { zh: '雪晶纹', en: 'Snowflake' }, { zh: '等高线', en: 'Contours' },
  ];
  const defaults = { coat: 0, helmet: 0, skis: 0, pack: 0, coatPattern: 0, skiPattern: 0 };
  const choices = { ...defaults };
  const uniforms = {};
  const listeners = [];
  function choiceCount(field) { return colors[field]?.length || patterns.length; }
  function normalize(field, index) { return Number.isInteger(index) && index >= 0 && index < choiceCount(field) ? index : 0; }
  try {
    const saved = JSON.parse(localStorage.getItem(storageSlot));
    if (saved) for (const field of Object.keys(defaults)) choices[field] = normalize(field, saved[field]);
  } catch (_) { }
  function uniformsFor(outfit) {
    const coat = normalize('coat', outfit?.coat), helmet = normalize('helmet', outfit?.helmet);
    const skis = normalize('skis', outfit?.skis), pack = normalize('pack', outfit?.pack);
    return {
      paintCoat: [...colors.coat[coat].rgb, normalize('coatPattern', outfit?.coatPattern)],
      paintHelmet: [...colors.helmet[helmet].rgb, 0],
      paintSki: [...colors.skis[skis].rgb, normalize('skiPattern', outfit?.skiPattern)],
      paintPack: [...colors.pack[pack].rgb, pack],
    };
  }
  function refresh() { Object.assign(uniforms, uniformsFor(choices)); }
  function save() {
    refresh();
    try { localStorage.setItem(storageSlot, JSON.stringify(choices)); } catch (_) { }
    for (const listener of listeners) listener(choices);
  }
  function set(field, index) { if (Object.prototype.hasOwnProperty.call(defaults, field)) { choices[field] = normalize(field, index); save(); } }
  function reset() { Object.assign(choices, defaults); save(); }
  refresh();
  const material = { paintCoat: 'vec4f', paintHelmet: 'vec4f', paintSki: 'vec4f', paintPack: 'vec4f' };
  const shader = `
fn gearPattern(uv: vec2f, style: f32, pixel: f32) -> f32 {
  let aa: f32 = clamp(pixel, 0.016, 0.22);
  let p: vec2f = fract(uv) - vec2f(0.5);
  if (style < 0.5) { return 0.0; }
  if (style < 1.5) {
    let k: f32 = abs(fract(uv.y + abs(p.x) * 0.95) - 0.5);
    return 1.0 - smoothstep(0.075, 0.075 + aa, k);
  }
  if (style < 2.5) {
    let q: vec2f = abs(p);
    let a: f32 = min(q.x, abs(q.x * 0.5 - q.y * 0.866));
    return (1.0 - smoothstep(0.019, 0.019 + aa * 0.65, a)) * (1.0 - smoothstep(0.23, 0.23 + aa, length(p)));
  }
  let h: f32 = sin(uv.x * 2.0) * 0.26 + cos(uv.x * 4.4 + uv.y * 1.05) * 0.12;
  return 1.0 - smoothstep(0.052, 0.052 + aa, abs(fract(uv.y + h) - 0.5));
}
fn gearPrint(base: vec3f, uv: vec2f, style: f32, pixel: f32) -> vec3f {
  let dark: f32 = step(0.42, dot(base, vec3f(0.21, 0.72, 0.07)));
  let ink: vec3f = mix(vec3f(0.77, 0.91, 0.98), vec3f(0.038, 0.077, 0.14), dark);
  return mix(base, ink, gearPattern(uv, style, pixel) * 0.68 * (1.0 - smoothstep(0.13, 0.32, pixel)));
}
fn gearTip(base: vec3f, original: vec3f, tip: vec3f) -> vec3f {
  return mix(tip, base * vec3f(0.70, 0.88, 1.10), step(0.01, distance(base, original)));
}
fn skiPrint(base: vec3f, u: f32, z: f32, style: f32, pixel: f32) -> vec3f {
  let aa: f32 = clamp(pixel * 4.0, 0.022, 0.14);
  let light: vec3f = vec3f(0.83, 0.95, 1.0);
  let dark: vec3f = mix(vec3f(0.014, 0.043, 0.074), base, 0.12);
  let rail: f32 = smoothstep(0.62, 0.62 + aa, abs(u));
  if (style < 1.5) {
    let ridge: f32 = fract(z * 3.3 - 0.28 * abs(u) + 0.23);
    let band: f32 = smoothstep(0.12, 0.12 + aa, ridge) * (1.0 - smoothstep(0.51, 0.51 + aa, ridge));
    let pin: f32 = 1.0 - smoothstep(0.027, 0.06 + aa, abs(ridge - 0.63));
    return mix(mix(mix(base, dark, band), light, pin * 0.9), dark, rail * 0.62);
  }
  if (style < 2.5) {
    let panels: f32 = max(smoothstep(-0.38, -0.45, z), smoothstep(0.25, 0.34, z));
    let p: vec2f = vec2f(u, (fract((z + 0.31) * 4.0) - 0.5) * 4.4);
    let q: vec2f = abs(p);
    let line: f32 = min(q.x, abs(q.x * 0.5 - q.y * 0.866));
    let flake: f32 = (1.0 - smoothstep(0.075, 0.085 + aa, line)) * (1.0 - smoothstep(0.49, 0.62 + aa, length(p)));
    return mix(mix(base, dark, max(panels, rail * 0.65)), light, flake * panels);
  }
  let iso: f32 = fract(z * 4.5 + 0.32 * sin(u * 2.8 + z * 6.8) + 0.21 * cos(z * 14.0 - u * 4.0));
  let valley: f32 = 1.0 - smoothstep(0.18, 0.25 + aa, abs(iso - 0.46));
  let line: f32 = 1.0 - smoothstep(0.032, 0.065 + aa, abs(iso - 0.71));
  return mix(mix(mix(base, dark, valley * 0.87), light, line * 0.84), base * 0.52, rail * 0.75);
}
`;
  return { colors, patterns, choices, uniforms, uniformsFor, material, shader, set, reset,
    onChange: listener => listeners.push(listener) };
})();
