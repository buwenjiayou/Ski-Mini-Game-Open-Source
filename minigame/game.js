const createRuntime = require('./runtime.js');
const createOverlay = require('./overlay.js');

const canvas = wx.createCanvas();
let gl;
try {
  gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true
  });
} catch (error) {
  console.warn('[ski] WebGL2', error);
}

function showUnsupported() {
  const { windowWidth: width, windowHeight: height } = wx.getWindowInfo();
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const message = '当前环境无法启动 WebGL2';
  if (!ctx) {
    wx.showModal({ title: '天空之境', content: message, showCancel: false });
    return;
  }
  ctx.fillStyle = '#122434';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#eff6fb';
  ctx.font = '20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(message, width / 2, height / 2);
}

if (gl) {
  const runtime = createRuntime(canvas, gl);
  runtime.overlay = createOverlay(runtime, gl);
  runtime.overlay.showBoot(0, '醒来', 28);
  runtime.raf(() => {
    try {
      require('./engine.js')(runtime);
      console.info('[ski] 微信小游戏 WebGL2 已初始化');
    } catch (error) {
      runtime.overlay.stopBoot();
      console.error('[ski] 启动失败', error);
      runtime.showError('加载引擎', error);
      runtime.overlay.draw(() => {
        runtime.overlay.text('小游戏启动失败', runtime.width / 2, runtime.height / 2, 17, 'center');
      }, true);
    }
  });
} else {
  showUnsupported();
}
