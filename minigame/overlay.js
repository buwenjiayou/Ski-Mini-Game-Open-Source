module.exports = function createOverlay(runtime, gl) {
  const surface = wx.createCanvas();
  const ctx = surface.getContext('2d', { willReadFrequently: true });
  const texture = gl.createTexture();
  const program = gl.createProgram();
  const vertexArray = gl.createVertexArray();
  const vertex = `#version 300 es
    out vec2 uv;
    void main() {
      vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
      uv = vec2(corner.x, 1.0 - corner.y);
      gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D overlayImage;
    uniform vec4 weather; // opacity, elapsed seconds, aspect ratio, scene
    uniform vec4 bootRail; // start x, y, width, completed fraction
    in vec2 uv;
    out vec4 color;

    vec2 random2(vec2 cell) {
      return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
    }
    float flurry(vec2 p, float density, float speed, float radius, float wind) {
      p = p * density - vec2(wind * speed, speed * .36) * weather.y;
      vec2 seed = random2(floor(p));
      vec2 d = fract(p) - mix(vec2(.2), vec2(.8), seed);
      float flicker = .68 + .32 * sin(weather.y * 2.0 + seed.x * 6.28);
      return (1.0 - smoothstep(radius * .24, radius, length(d * vec2(.66, 1.2)))) * flicker;
    }
    vec3 caveLight(vec3 base) {
      float t = weather.y;
      vec2 entrance = (uv - vec2(.33, .47)) * vec2(weather.z, 1.0);
      float angle = atan(entrance.y, entrance.x + .0001);
      float rays = pow(.5 + .5 * cos(angle * 12.0 + sin(angle * 3.0 + t * .64)), 5.0);
      float opening = 1.0 - smoothstep(.04, 1.07, length(entrance));
      float ice = smoothstep(.23, .78, base.b - base.r * .52);
      float phase = uv.x * 34.0 - uv.y * 6.0 + sin(uv.y * 11.0) * 1.25 - t * 1.8;
      float caustic = pow(.5 + .5 * sin(phase), 12.0);
      vec3 cold = vec3(.22, .76, 1.0);
      float reveal = smoothstep(.34, .66, uv.x);
      base += (1.0 - base) * cold * ((.05 + rays * .075) * opening + caustic * ice * .12) * reveal;
      vec2 p = uv * vec2(weather.z, 1.0);
      float dust = flurry(p, 39.0, .66, .089, .6) * .38
        + flurry(p + .41, 22.0, .83, .117, .76) * .46
        + flurry(p + .78, 10.0, 1.0, .155, .94) * .33;
      return mix(base, vec3(.70, .92, 1.0), dust * smoothstep(.34, .64, uv.x));
    }
    void main() {
      color = texture(overlayImage, uv);
      if (weather.w > 1.0 && weather.x >= 0.0) {
        color.rgb = caveLight(color.rgb);
        float filled = bootRail.z * bootRail.w;
        if (filled > 0.0) {
          float x = uv.x - bootRail.x;
          float y = abs(uv.y - bootRail.y);
          float sweep = mod(weather.y * .62, 1.0) * filled;
          float offset = (x - sweep) * 98.0;
          float shimmer = exp(-offset * offset) * (1.0 - smoothstep(0.0, .011, y));
          float onRail = step(0.0, x) * step(x, filled);
          float tip = length(vec2((x - filled) * weather.z, y));
          float halo = exp(-tip * 155.0) * (.42 + .18 * sin(weather.y * 4.5));
          color.rgb = mix(color.rgb, vec3(.79, .94, 1.0), shimmer * onRail * .48 + halo * .7);
        }
        color.a *= weather.x;
        return;
      }
      if (weather.x >= 0.0) {
        vec2 p = uv * vec2(weather.z, 1.0);
        float edge = smoothstep(.20, .72, uv.x);
        float snow = flurry(p, 32.0, 1.0, .075, weather.w) * .21
          + flurry(p + .37, 17.0, 1.6, .096, weather.w) * .33
          + flurry(p + .79, 8.0, 2.4, .14, weather.w) * .28;
        float shaft = uv.x - .74 + (uv.y - .27) * weather.w * .34 + sin(weather.y * .8) * .07;
        float light = exp(-shaft * shaft * 105.0) * (1.0 - smoothstep(.20, .83, uv.y)) * edge;
        vec3 tint = weather.w < 0.0 ? vec3(.92, .57, .80) : vec3(.53, .84, 1.0);
        color.rgb += (1.0 - color.rgb) * tint * (light * .19);
        color.rgb = mix(color.rgb, vec3(.85, .94, 1.0), snow * mix(.2, 1.0, edge));
        color.a *= weather.x;
      }
    }`;

  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error('小游戏界面着色器编译失败：' + gl.getProgramInfoLog(program));
  }
  const sampler = gl.getUniformLocation(program, 'overlayImage');
  const weather = gl.getUniformLocation(program, 'weather');
  const rail = gl.getUniformLocation(program, 'bootRail');
  const bootRail = [0, 0, 0, 0];
  let paintedAt = -Infinity;
  let uploaded = false;
  let bootPaint = null;
  let bootFramePending = false;
  const buttons = [];
  const snow = '#f4f7fb';
  const sun = '#ffd08a';
  const dim = 'rgba(244,247,251,.66)';
  const line = 'rgba(244,247,251,.34)';
  const glass = 'rgba(7,11,18,.56)';
  const families = { serif: 'SimSun, serif', numbers: 'sans-serif', ui: 'sans-serif' };
  function loadFont(alias, file) {
    if (typeof wx.loadFont !== 'function') return;
    try {
      const family = wx.loadFont('assets/' + file);
      if (family) families[alias] = '"' + family + '", ' + families[alias];
    } catch (error) {
      console.warn('[ski] 字体读取失败', file, error);
    }
  }
  loadFont('serif', 'NotoSerifSC.ttf');
  loadFont('numbers', 'Jost.ttf');
  let loadingArt;
  let slopeArt;
  let summitArt;
  let badges;
  function loadImage(file, loaded) {
    const source = runtime.createImage();
    source.onload = () => { loaded(source); paintedAt = -Infinity; };
    source.onerror = error => console.warn('[ski] 图片读取失败', file, error);
    source.src = 'assets/' + file;
  }
  loadImage('loading-ice-cave.jpg', source => { loadingArt = source; });
  loadImage('loading-slope.jpg', source => { slopeArt = source; });
  loadImage('loading-summit.jpg', source => { summitArt = source; });
  loadImage('skill-badges.png', source => { badges = source; });

  function text(label, x, y, size, align = 'left', color = snow, style = {}) {
    ctx.save();
    ctx.font = (style.weight || 400) + ' ' + size + 'px ' + families[style.font || 'ui'];
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (style.shadow) {
      ctx.shadowColor = 'rgba(5,8,13,.65)';
      ctx.shadowBlur = 9;
      ctx.shadowOffsetY = 1;
    }
    ctx.fillText(label, x, y);
    ctx.restore();
  }
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function fade(opacity, paint) {
    ctx.save();
    ctx.globalAlpha = opacity;
    try { paint(); } finally { ctx.restore(); }
  }
  function box(x, y, w, h, radius, fill, stroke) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = 1; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function gradient(x0, y0, x1, y1, stops) {
    const fill = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    return fill;
  }
  function strokeLine(x0, y0, x1, y1, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function arc(x, y, radius, fraction, color, width = 2) {
    if (fraction <= 0) return;
    ctx.beginPath();
    ctx.arc(x, y, radius, -Math.PI / 2, (Math.PI * 2 * fraction) - Math.PI / 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  // These are the same line drawings used in template.html and its weather readout.
  const icons = {
    menu: [[[4,6],[16,6]],[[4,10],[16,10]],[[4,14],[16,14]]],
    camera: [[[13.5,9],[17.5,6.8],[17.5,14.2],[13.5,12]]],
    sound: [[[3,7.6],[5.6,7.6],[9.4,4.4],[9.4,15.6],[5.6,12.4],[3,12.4],[3,7.6]]],
    mute: [[[12.6,7.6],[17,12.4]],[[17,7.6],[12.6,12.4]]],
    keys: [[[5.5,8.5],[6.5,8.5]],[[9.5,8.5],[10.5,8.5]],[[13.5,8.5],[14.5,8.5]],[[6.5,11.5],[13.5,11.5]]],
    back: [[[12.5,4.5],[7,10],[12.5,15.5]]],
    light: [[[10,2],[10,18]],[[2.7,5.75],[17.25,14.25]],[[2.7,14.25],[17.25,5.75]]],
    heavy: [[[10,1.5],[10,18.5]],[[2,5.25],[18,14.75]],[[2,14.75],[18,5.25]]],
    clear: [[[10,2],[10,4]],[[10,16],[10,18]],[[2,10],[4,10]],[[16,10],[18,10]],[[4.25,4.25],[5.6,5.6]],[[14.4,14.4],[15.75,15.75]],[[4.25,15.75],[5.6,14.4]],[[14.4,5.6],[15.75,4.25]]],
    aurora: [[[4,16.5],[5.8,11],[7,6.25]],[[10,16.75],[11,10.5],[11.9,5]],[[15.75,16.25],[16.9,11],[17.9,6.75]]]
  };
  const viewpoints = {
    chase: { lines: [[[15,9],[15,15.5]],[[11,19],[19,19]]], circle: [15,6.5,2.4] },
    fp: { lines: [], circle: [15,11,3] },
    tips: { lines: [[[9,21],[12,4]],[[21,21],[18,4]]] },
    low: { lines: [[[2,18],[28,18]],[[18,11],[18,16]],[[5,16],[9,14]]], circle: [18,9,2] },
    high: { lines: [[[15,2],[15,8]],[[12,5],[15,8],[18,5]],[[8,20],[22,20]]], circle: [15,15,2.4] },
    left: { lines: [[[3,11],[9,11]],[[6,8],[9,11],[6,14]],[[19,9],[19,16]],[[15,19],[23,19]]], circle: [19,7,2.2] },
    right: { lines: [[[27,11],[21,11]],[[24,8],[21,11],[24,14]],[[11,9],[11,16]],[[7,19],[15,19]]], circle: [11,7,2.2] },
    front: { lines: [[[15,10],[15,16]],[[10,12],[15,10],[20,12]],[[11,19],[19,19]]], circle: [15,7,2.6] },
    far: { lines: [[[15,2],[15,6]],[[15,16],[15,20]],[[6,11],[10,11]],[[20,11],[24,11]]], circle: [15,11,7] }
  };
  function linePaths(paths) {
    for (const [start, ...positions] of paths) {
      ctx.moveTo(...start);
      for (const point of positions) ctx.lineTo(...point);
    }
  }
  function viewpoint(name, x, y, color) {
    const { lines, circle } = viewpoints[name];
    ctx.save();
    ctx.translate(x - 15, y - 11);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    linePaths(lines);
    if (name === 'fp') {
      ctx.moveTo(3, 11);
      ctx.bezierCurveTo(7, 5, 23, 5, 27, 11);
      ctx.bezierCurveTo(23, 17, 7, 17, 3, 11);
    }
    if (circle) {
      const [cx, cy, radius] = circle;
      ctx.moveTo(cx + radius, cy);
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.restore();
  }
  function icon(name, x, y, size, color = snow) {
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 20, size / 20);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const paths = name === 'mute' ? [...icons.sound, ...icons.mute] : icons[name];
    linePaths(paths);
    if (name === 'sound') {
      ctx.moveTo(12.4, 7.4); ctx.quadraticCurveTo(14.6, 10, 12.4, 12.6);
      ctx.moveTo(14.6, 5.2); ctx.quadraticCurveTo(18.7, 10, 14.6, 14.8);
    } else if (name === 'clear') {
      ctx.moveTo(13, 10); ctx.arc(10, 10, 3, 0, Math.PI * 2);
    }
    ctx.stroke();
    if (name === 'camera') box(2.5, 6, 11, 9, 2, null, color);
    if (name === 'keys') box(2.5, 5.5, 15, 9, 2, null, color);
    ctx.restore();
  }

  function target(x, y, w, h, action, release) {
    buttons.push({ x, y, w, h, action, release });
  }
  function button(label, x, y, w, h, action, options = {}) {
    const color = options.primary ? '#ffe2b5' : options.quiet ? dim : snow;
    box(x, y, w, h, options.pill ? h / 2 : 10,
      options.primary && options.accent ? 'rgba(255,208,138,.12)' : options.quiet ? 'rgba(5,8,13,.30)' : glass,
      options.primary ? 'rgba(255,208,138,.72)' : options.quiet ? 'rgba(244,247,251,.16)' : line);
    const labelOffset = options.viewpoint ? 10 : 0;
    text(label, x + w / 2 + (options.icon ? 9 : 0), y + h / 2 + labelOffset, options.size || 13, 'center',
      color, { weight: 600, shadow: true });
    if (options.icon) icon(options.icon, x + 17, y + h / 2, 17, color);
    if (options.viewpoint) viewpoint(options.viewpoint, x + w / 2, y + h / 2 - 10, color);
    target(x, y, w, h, action, options.release);
  }
  function skill(label, index, x, y, size, action, options) {
    ctx.save();
    if (options.blocked) ctx.globalAlpha = 0.57;
    box(x, y, size, size - 2, 14, glass, options.active ? sun : line);
    if (options.progress > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + size / 2, y + size / 2);
      ctx.arc(x + size / 2, y + size / 2, size, -Math.PI / 2, Math.PI * 2 * options.progress - Math.PI / 2);
      ctx.closePath();
      ctx.clip();
      box(x, y, size, size - 2, 14, null, sun);
      ctx.restore();
    }
    if (badges) {
      const badge = Math.min(32, size - 25);
      const sourceWidth = badges.width / 3;
      ctx.drawImage(badges, sourceWidth * index, 0, sourceWidth, badges.height,
        x + (size - badge) / 2, y + 3, badge, badge);
    }
    text(label, x + size / 2, y + size - 16, 10, 'center', snow, { weight: 600 });
    text(options.readout, x + size / 2, y + size - 7, 8, 'center', dim, { font: 'numbers' });
    ctx.restore();
    target(x, y, size, size - 2, action);
  }

  function loading(progress, label, left) {
    const { width, height } = runtime;
    left = Math.max(left, width * 0.085);
    if (loadingArt) {
      const scale = Math.max(width / loadingArt.width, height / loadingArt.height);
      const w = loadingArt.width * scale, h = loadingArt.height * scale;
      ctx.drawImage(loadingArt, (width - w) * .44, (height - h) * .51, w, h);
    }
    rect(0, 0, width, height, gradient(0, 0, width, 0, [
      [0, 'rgba(4,15,32,.94)'], [.33, 'rgba(6,24,47,.72)'],
      [.57, 'rgba(9,34,59,.08)'], [1, 'rgba(9,28,63,0)']
    ]));
    rect(0, 0, width, height, gradient(0, 0, 0, height, [
      [0, 'rgba(5,13,31,.08)'], [.6, 'rgba(5,13,29,0)'], [1, 'rgba(4,11,24,.29)']
    ]));
    const top = height * .33;
    const titleSize = Math.min(76, height * .16);
    const widthBar = Math.min(370, width * .46, width - left - 22);
    const railY = height * .69;
    text('天空之境', left, top, titleSize, 'left', snow, { font: 'serif', weight: 700, shadow: true });
    text('SKY REALM', left, top + titleSize * .8, 16, 'left', '#b5e5ff', { font: 'numbers', weight: 500 });
    text('布文佳油  带你解锁滑雪天赋', left, top + titleSize * .8 + 23, 13, 'left', dim);
    rect(left, railY, widthBar, 2, 'rgba(174,213,246,.35)');
    if (progress > 0) {
      const fillWidth = widthBar * progress;
      rect(left, railY, fillWidth, 2, gradient(left, 0, left + fillWidth, 0, [
        [0, '#3b87ce'], [.64, '#9ce5ff'], [1, '#edfaff']
      ]));
    }
    bootRail[0] = left / width;
    bootRail[1] = (railY + 1) / height;
    bootRail[2] = widthBar / width;
    bootRail[3] = progress;
    text(label, left, railY + 19, 13, 'left', '#d1e3f4');
    text(Math.floor(progress * 100) + '%', left + widthBar, railY + 18, 20, 'right', snow, { font: 'numbers' });
  }

  function mountainLoading(transition, edges) {
    const { width, height } = runtime;
    const { returning, destination, fraction, stage, startedAt } = transition;
    const time = Math.max(0, (runtime.clock.now() - startedAt) / 1000);
    const art = (returning ? summitArt : slopeArt) || loadingArt;
    const accent = returning ? '#ffdcac' : '#c0efff';
    rect(0, 0, width, height, '#101f32');
    if (art) {
      // Overscan keeps the HUD in the source screenshots outside the new frame.
      const scale = Math.max(width / art.width, height / art.height) * (1.20 + .035 * (1 - Math.exp(-time)));
      const w = art.width * scale, h = art.height * scale;
      const drift = Math.min(width * .016, (w - width) * .08) * Math.sin(time * .8);
      ctx.drawImage(art, (width - w) * (returning ? .53 : .46) + drift, (height - h) * .46, w, h);
    }
    rect(0, 0, width, height, gradient(0, 0, width, 0, [
      [0, 'rgba(5,11,23,.95)'], [.33, 'rgba(8,18,32,.82)'],
      [.63, 'rgba(12,26,44,.28)'], [1, 'rgba(7,15,31,.03)']
    ]));
    rect(0, 0, width, height, gradient(0, 0, 0, height, [
      [0, 'rgba(7,14,28,.28)'], [.56, 'rgba(7,14,28,0)'], [1, 'rgba(5,10,21,.52)']
    ]));
    const glowX = width * (returning ? .68 : .63);
    const glowY = height * (returning ? .29 : .22);
    const glow = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, height * .63);
    glow.addColorStop(0, returning ? 'rgba(232,168,221,.21)' : 'rgba(135,219,255,.25)');
    glow.addColorStop(1, 'rgba(125,165,233,0)');
    rect(0, 0, width, height, glow);

    const x = Math.max(edges.left + 10, width * .09);
    const top = Math.max(edges.top + 8, height * .26);
    const railWidth = Math.min(328, width - x - edges.right - 10, width * .49);
    const railY = top + Math.min(134, height * .41);
    const tail = railWidth * fraction;
    text(destination, x, top, 13, 'left', accent, { weight: 600 });
    text(returning ? '正在返回雪山' : '正在铺雪', x, top + Math.min(42, height * .14),
      Math.min(43, height * .13), 'left', snow, { font: 'serif', weight: 600, shadow: true });
    text(stage, x, railY - 19, 12, 'left', 'rgba(238,246,253,.85)');
    text(Math.floor(fraction * 100) + '%', x + railWidth, railY - 21, 24, 'right', snow, { font: 'numbers', weight: 400 });
    rect(x, railY, railWidth, 2, 'rgba(206,229,249,.34)');
    if (tail > 0) {
      const fill = gradient(x, 0, x + tail, 0, [
        [0, returning ? '#8d80d3' : '#648dca'], [.65, accent], [1, '#f5fbff']
      ]);
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 11;
      rect(x, railY, tail, 2, fill);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x + tail, railY + 1);
    ctx.rotate(Math.PI / 4);
    rect(-2.5, -2.5, 5, 5, accent);
    ctx.restore();
    for (const marker of [.25, .5, .75, 1]) {
      rect(x + railWidth * marker, railY + 7, 1, 4, marker <= fraction ? accent : 'rgba(220,237,250,.30)');
    }
  }

  function draw(paint, solid = false, invalidateRenderer, transition = null, boot = false) {
    const loading = boot || !!transition;
    const dpr = Math.min(runtime.dpr, 2, Math.sqrt(1e6 / (runtime.width * runtime.height)));
    const width = loading ? runtime.view.width : Math.max(1, Math.round(runtime.width * dpr));
    const height = loading ? runtime.view.height : Math.max(1, Math.round(runtime.height * dpr));
    const now = runtime.clock.now();
    const resized = surface.width !== width || surface.height !== height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, runtime.view.width, runtime.view.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true, true, true, true);
    if (solid) {
      gl.clearColor(0.055, 0.105, 0.158, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (!uploaded || resized || (!boot && now - paintedAt >= 70) || paintedAt === -Infinity) {
      if (resized) {
        surface.width = width;
        surface.height = height;
      }
      buttons.length = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.setTransform(width / runtime.width, 0, 0, height / runtime.height, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = loading ? 'high' : 'low';
      paint();
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const pixels = ctx.getImageData(0, 0, width, height).data;
      if (!uploaded || resized) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      }
      uploaded = true;
      paintedAt = now;
    }
    gl.useProgram(program);
    gl.uniform1i(sampler, 0);
    const time = transition ? Math.max(0, (now - transition.startedAt) / 1000) : now / 1000;
    gl.uniform4f(weather, boot ? 1 : transition ? transition.opacity : -1, time,
      runtime.width / runtime.height, boot ? 2 : transition && transition.returning ? -1 : 1);
    if (boot) gl.uniform4f(rail, bootRail[0], bootRail[1], bootRail[2], bootRail[3]);
    gl.bindVertexArray(vertexArray);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (invalidateRenderer) invalidateRenderer();
  }

  function animateBoot() {
    bootFramePending = false;
    if (!bootPaint) return;
    if (!runtime.document.hidden) draw(bootPaint.paint, true, bootPaint.invalidateRenderer, null, true);
    bootFramePending = true;
    runtime.raf(animateBoot);
  }

  function showBoot(progress, label, left, invalidateRenderer) {
    bootPaint = { paint: () => loading(progress, label, left), invalidateRenderer };
    paintedAt = -Infinity;
    if (!bootFramePending) animateBoot();
  }

  function stopBoot() {
    bootPaint = null;
    paintedAt = -Infinity;
  }

  function hit(x, y) {
    return buttons.find(button => x >= button.x && y >= button.y &&
      x < button.x + button.w && y < button.y + button.h);
  }
  return {
    text, rect, fade, box, gradient, strokeLine, arc, button, icon, target, skill, loading, mountainLoading, draw, hit,
    showBoot, stopBoot,
    refresh: () => { paintedAt = -Infinity; }
  };
};
