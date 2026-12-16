const LoadingFX = (() => {
  let canvas, gl, program, uniforms, frame = 0, scene = 0, start = 0, motion;
  const vertex = `#version 300 es
    out vec2 uv;
    void main() {
      vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
      uv = vec2(corner.x, 1.0 - corner.y);
      gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform vec3 weather; // elapsed seconds, aspect ratio, scene
    in vec2 uv;
    out vec4 color;

    vec2 random2(vec2 cell) {
      return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
    }
    float flurry(vec2 p, float density, float speed, float radius, float wind) {
      p = p * density - vec2(wind * speed, speed * .36) * weather.x;
      vec2 seed = random2(floor(p));
      vec2 d = fract(p) - mix(vec2(.2), vec2(.8), seed);
      float flicker = .68 + .32 * sin(weather.x * 2.0 + seed.x * 6.28);
      return (1.0 - smoothstep(radius * .24, radius, length(d * vec2(.66, 1.2)))) * flicker;
    }
    void main() {
      float t = weather.x;
      vec2 p = uv * vec2(weather.y, 1.0);
      float edge = smoothstep(.20, .72, uv.x);
      if (weather.z > 1.0) {
        vec2 entrance = (uv - vec2(.33, .47)) * vec2(weather.y, 1.0);
        float angle = atan(entrance.y, entrance.x + .0001);
        float rays = pow(.5 + .5 * cos(angle * 12.0 + sin(angle * 3.0 + t * .64)), 5.0);
        float opening = 1.0 - smoothstep(.04, 1.07, length(entrance));
        float phase = uv.x * 34.0 - uv.y * 6.0 + sin(uv.y * 11.0) * 1.25 - t * 1.8;
        float caustic = pow(.5 + .5 * sin(phase), 12.0);
        float dust = flurry(p, 39.0, .66, .089, .6) * .38
          + flurry(p + .41, 22.0, .83, .117, .76) * .46
          + flurry(p + .78, 10.0, 1.0, .155, .94) * .33;
        float iceLight = ((.05 + rays * .075) * opening + caustic * .084) * smoothstep(.34, .66, uv.x);
        color = vec4(mix(vec3(.22, .76, 1.0), vec3(.70, .92, 1.0), min(1.0, dust * 2.0)),
          iceLight + dust * smoothstep(.34, .64, uv.x));
      } else {
        float wind = weather.z;
        float snow = flurry(p, 32.0, 1.0, .075, wind) * .21
          + flurry(p + .37, 17.0, 1.6, .096, wind) * .33
          + flurry(p + .79, 8.0, 2.4, .14, wind) * .28;
        float shaft = uv.x - .74 + (uv.y - .27) * wind * .34 + sin(t * .8) * .07;
        float light = exp(-shaft * shaft * 105.0) * (1.0 - smoothstep(.20, .83, uv.y)) * edge;
        vec3 tint = wind < 0.0 ? vec3(.92, .57, .80) : vec3(.53, .84, 1.0);
        color = vec4(mix(tint, vec3(.85, .94, 1.0), min(1.0, snow * 3.0)),
          light * .19 + snow * mix(.2, 1.0, edge));
      }
    }`;

  function init(node) {
    canvas = node;
    motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) return;
    try {
      gl = canvas.getContext('webgl2', { alpha: true, depth: false, antialias: false, premultipliedAlpha: false });
      if (!gl) return;
      program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      uniforms = gl.getUniformLocation(program, 'weather');
      play('cave');
    } catch (error) {
      program = null;
      console.warn('Loading effects:', error);
    }
  }

  function draw(now) {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const scale = Math.min(devicePixelRatio || 1, Math.sqrt(3.4e6 / (width * height)));
    const w = Math.round(width * scale), h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.useProgram(program);
    gl.uniform3f(uniforms, (now - start) / 1000, width / height, scene);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    frame = requestAnimationFrame(draw);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function play(name) {
    stop();
    if (!program || motion.matches || gl.isContextLost()) return;
    scene = name === 'cave' ? 2 : name === 'summit' ? -1 : 1;
    start = performance.now();
    frame = requestAnimationFrame(draw);
  }

  return { init, play, stop };
})();
