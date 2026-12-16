module.exports = function createRuntime(canvas, gl) {
  const viewport = wx.getWindowInfo();
  const menuBounds = () => typeof wx.getMenuButtonBoundingClientRect === 'function'
    ? wx.getMenuButtonBoundingClientRect() : undefined;
  const started = Date.now();
  const clock = { now: () => Date.now() - started };
  const nativeRaf = typeof canvas.requestAnimationFrame === 'function'
    ? canvas.requestAnimationFrame.bind(canvas)
    : typeof requestAnimationFrame === 'function' ? requestAnimationFrame : callback => setTimeout(callback, 16);
  const raf = callback => nativeRaf(() => callback(clock.now()));

  function events() {
    const handlers = new Map();
    return {
      addEventListener(name, callback) {
        if (!handlers.has(name)) handlers.set(name, []);
        handlers.get(name).push(callback);
      },
      emit(name, payload) {
        for (const callback of handlers.get(name) || []) callback(payload);
      }
    };
  }

  const view = {
    ...events(),
    get width() { return canvas.width; },
    get height() { return canvas.height; },
    getContext(kind) { return kind === 'webgl2' ? gl : null; }
  };
  const eventTarget = events();
  const document = {
    ...events(),
    hidden: false,
    getElementById(id) { return id === 'view' ? view : null; }
  };
  let renderer = '';
  try {
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch (_) {}
  const window = {
    COLD_SMOKE: { wechat: true, noTilt: true, noDev: true, renderer },
    matchMedia: query => ({ matches: !query.includes('fine') }),
    ontouchstart: null
  };
  const runtime = {
    view, document, window, raf, clock,
    width: viewport.windowWidth,
    height: viewport.windowHeight,
    dpr: viewport.pixelRatio || 1,
    safeArea: viewport.safeArea,
    menu: menuBounds(),
    createImage: () => typeof canvas.createImage === 'function' ? canvas.createImage() : wx.createImage(),
    showError(stage, error) {
      const detail = String(error && error.message || error);
      const copyable = [stage, detail, error && error.stack].filter(Boolean).join('\n').slice(0, 3000);
      wx.showModal({
        title: '天空之境 · ' + stage,
        content: detail.slice(0, 180),
        cancelText: '关闭',
        confirmText: '复制详情',
        success(result) { if (result.confirm) wx.setClipboardData({ data: copyable }); }
      });
    },
    storage: {
      getItem(key) {
        const value = wx.getStorageSync(key);
        return value === '' ? null : value;
      },
      setItem(key, value) { wx.setStorageSync(key, String(value)); },
      removeItem(key) { wx.removeStorageSync(key); }
    },
    addEventListener: eventTarget.addEventListener,
    dispatchPointer(name, touch) {
      let stopped = false;
      const event = {
        target: view,
        pointerId: touch.identifier,
        pointerType: 'touch',
        clientX: touch.clientX,
        clientY: touch.clientY,
        button: 0,
        stopPropagation() { stopped = true; }
      };
      eventTarget.emit(name, event);
      if (!stopped) view.emit(name, event);
    },
    visibilityChanged: null
  };
  const maxSide = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
  function resizeDisplay() {
    const { width, height, dpr } = runtime;
    const scale = Math.min(dpr, maxSide / Math.max(width, height), Math.sqrt(3.4e6 / (width * height)));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
  }
  resizeDisplay();

  if (typeof canvas.addEventListener === 'function') {
    canvas.addEventListener('webglcontextlost', event => view.emit('webglcontextlost', event));
  }
  if (typeof wx.onWindowResize === 'function') {
    wx.onWindowResize(() => {
      const next = wx.getWindowInfo();
      runtime.width = next.windowWidth;
      runtime.height = next.windowHeight;
      runtime.dpr = next.pixelRatio || 1;
      runtime.safeArea = next.safeArea;
      runtime.menu = menuBounds();
      resizeDisplay();
      eventTarget.emit('resize');
    });
  }
  function setHidden(hidden) {
    document.hidden = hidden;
    if (hidden) eventTarget.emit('blur');
    if (runtime.visibilityChanged) runtime.visibilityChanged(hidden);
    document.emit('visibilitychange');
  }
  wx.onHide(() => setHidden(true));
  wx.onShow(() => setHidden(false));
  return runtime;
};
