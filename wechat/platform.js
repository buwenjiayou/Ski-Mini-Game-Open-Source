const window = platform.window;
const self = window;
const document = platform.document;
const addEventListener = platform.addEventListener;
const requestAnimationFrame = platform.raf;
const performance = platform.clock;
const localStorage = platform.storage;
const sessionStorage = localStorage;
const location = { pathname: '/', search: '?backend=webgl2&lang=zh&v-par=a', hash: '' };
const navigator = { language: 'zh-CN', maxTouchPoints: 5 };
const screen = {
  get width() { return platform.width; },
  get height() { return platform.height; },
  orientation: { angle: 0 }
};
const matchMedia = window.matchMedia;

// WeChat's JavaScript engines do not all expose the same library helpers.
if (!Array.prototype.flatMap) Object.defineProperty(Array.prototype, 'flatMap', {
  configurable: true, writable: true,
  value: function (map, receiver) {
    const result = [];
    this.forEach((item, index) => {
      const value = map.call(receiver, item, index, this);
      if (Array.isArray(value)) value.forEach(entry => result.push(entry));
      else result.push(value);
    });
    return result;
  }
});
if (!Object.fromEntries) Object.defineProperty(Object, 'fromEntries', {
  configurable: true, writable: true,
  value: function (entries) {
    const result = {};
    for (const [key, value] of entries) {
      Object.defineProperty(result, key, { value, enumerable: true, writable: true, configurable: true });
    }
    return result;
  }
});

let innerWidth = platform.width;
let innerHeight = platform.height;
let devicePixelRatio = platform.dpr;
addEventListener('resize', () => {
  innerWidth = platform.width;
  innerHeight = platform.height;
  devicePixelRatio = platform.dpr;
});

class URLSearchParams {
  constructor(query) {
    this.params = new Map(query.replace(/^\?/, '').split('&').filter(Boolean).map(pair => {
      const [name, value = ''] = pair.split('=');
      return [decodeURIComponent(name), decodeURIComponent(value)];
    }));
  }
  get(key) { return this.params.get(key) ?? null; }
  has(key) { return this.params.has(key); }
}

if (typeof wx.createWebAudioContext === 'function') {
  window.AudioContext = function () {
    const context = wx.createWebAudioContext();
    if (typeof context.addEventListener !== 'function') {
      context.addEventListener = (type, callback) => {
        if (type === 'statechange' && typeof context.onStateChange === 'function') context.onStateChange(callback);
      };
    }
    return context;
  };
}

const ignore = () => {};
const Multiplayer = { init: ignore, ready: ignore, running: () => false, finishRun: ignore };
const MultiplayerRun = { draw: ignore, drawJets: ignore, publish: ignore };
const XR = { active: false, probe: () => false };
