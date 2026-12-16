const fs = require('node:fs');
const path = require('node:path');
const { transformSync } = require('esbuild');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const uploadRoot = path.join(root, 'minigame');
const excluded = /^(?:19|20_director|21_xr|93_replay|94_routecard)/;
const files = fs.readdirSync(path.join(root, 'src')).filter(file =>
  file.endsWith('.js') && !excluded.test(file)).sort();
files.splice(files.indexOf('90_render.js'), 0, '../wechat/ui.js');
const webAndNative = /\/\*(native|web)\{\*\/[\s\S]*?\/\*\}\1\*\//g;
const source = [
  "'use strict';",
  'module.exports = function startGame(platform) {',
  fs.readFileSync(path.join(root, 'wechat', 'platform.js'), 'utf8'),
  fs.readFileSync(path.join(root, 'wechat', 'audio.js'), 'utf8'),
  ...files.map(file => fs.readFileSync(path.join(root, 'src', file), 'utf8').replace(webAndNative, '')),
  '};'
].join('\n');

const assets = {
  'loading-ice-cave.jpg': 'docs/media/loading-ice-cave-hd.jpg',
  'loading-slope.jpg': 'docs/media/day.jpg',
  'loading-summit.jpg': 'docs/media/night.jpg',
  'skill-badges.png': 'data/skill-badges.png',
  'NotoSerifSC.ttf': 'wechat/fonts/NotoSerifSC.ttf',
  'Jost.ttf': 'wechat/fonts/Jost.ttf',
  'OFL-NotoSerifSC.txt': 'wechat/fonts/OFL-NotoSerifSC.txt',
  'OFL-Jost.txt': 'wechat/fonts/OFL-Jost.txt'
};
for (const name of ['wind', 'wind-fast', 'snow', 'snow-edge', 'music', 'land', 'pole', 'brush', 'crash', 'bear', 'ring', 'defeat']) {
  assets['audio/' + name + '.mp3'] = 'wechat/audio/' + name + '.mp3';
}
const hash = createHash('sha1').update(source).digest('hex').slice(0, 16);
const compiled = transformSync(source.replace("'__BUILD_HASH__'", "'" + hash + "'"), {
  // Keep the bundle compatible with the WeChat preview packager.
  target: 'es2017',
  minifySyntax: true,
  minifyWhitespace: true,
  charset: 'utf8',
  sourcefile: 'engine.js',
});
const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').trim();
const engine = '/*\n' + license + '\n*/\n' + compiled.code;
const copies = Object.entries(assets).map(([name, file]) => [
  path.join(uploadRoot, 'assets', name), fs.readFileSync(path.join(root, file))
]);
const output = new Map([[path.join(uploadRoot, 'engine.js'), engine], ...copies]);
function packageSize(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((total, entry) => {
    const file = path.join(dir, entry.name);
    if (output.has(file)) return total;
    return total + (entry.isDirectory() ? packageSize(file) : fs.statSync(file).size);
  }, 0);
}
const mainBytes = packageSize(uploadRoot) + [...output.values()].reduce((total, data) =>
  total + Buffer.byteLength(data), 0);
if (mainBytes > 4 * 1024 * 1024) throw new Error('WeChat Mini Game main package exceeds 4 MiB');
for (const [file, data] of output) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}
console.log('WeChat Mini Game main package: ' + (mainBytes / 1024 / 1024).toFixed(2) + ' MiB');
