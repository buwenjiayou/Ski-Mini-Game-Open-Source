// concatenates src/*.js (sorted) + template into dist/index.html (single self-contained page)
// Blocks marked /*native{*/ … /*}native*/ are the iOS and visionOS paths. The web page leaves them out;
// ios/build-resources.sh concatenates the sources as they are.
const fs = require('fs'), path = require('path');
const { transformSync } = require('esbuild');
const root = __dirname, srcDir = path.join(root, 'src');
function stripNative(src) {
  const open = (src.match(/\/\*native\{\*\//g) || []).length;
  const close = (src.match(/\/\*\}native\*\//g) || []).length;
  if (open !== close) throw new Error('unbalanced /*native{*/ markers: ' + open + ' open, ' + close + ' close');
  const out = src.replace(/\/\*native\{\*\/[\s\S]*?\/\*\}native\*\//g, '');
  if (out.includes('/*native{*/') || out.includes('/*}native*/')) throw new Error('unbalanced /*native{*/ markers');
  return { out, n: open };
}
const files = fs.readdirSync(srcDir).filter(f => f.endsWith('.js')).sort();
let js = '';
for (const f of files) js += '\n// ===== ' + f + ' =====\n' + fs.readFileSync(path.join(srcDir, f), 'utf8');
const stripped = stripNative(js);
js = stripped.out;
// (which build this is, for the store the second start reads back: 00e_cache.js. A hash of the whole script, so any change is a new key)
js = js.replace("'__BUILD_HASH__'", () => "'" + require('crypto').createHash('sha1').update(js).digest('hex').slice(0, 16) + "'");
let tpl = fs.readFileSync(path.join(root, 'template.html'), 'utf8');
const loadingArt = { cave: 'loading-ice-cave-hd.jpg', slope: 'day.jpg', summit: 'night.jpg' };
tpl = tpl.replace('/*__LOAD_ART__*/', () => Object.entries(loadingArt).map(([scene, file]) => {
  const image = fs.readFileSync(path.join(root, 'docs', 'media', file)).toString('base64');
  return '#load[data-scene="' + scene + '"] { --load-image: url("data:image/jpeg;base64,' + image + '"); }';
}).join('\n'));
tpl = tpl.replace('id="load" class=', () => 'id="load" data-scene="cave" class=');
const skillBadges = fs.readFileSync(path.join(root, 'data', 'skill-badges.png')).toString('base64');
tpl = tpl.replace('./skill-badges.png', () => 'data:image/png;base64,' + skillBadges);
// Keep the upstream MIT notice in the self-contained distributable.
const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').trim();
tpl += '\n<!--\n' + license + '\n-->\n';
// the three faces ride inside the page (the same subsets the 小红书 package carries, xhs/fonts/, made by tools/fetch-xhs-fonts.js), so the
// title is set in its own Song wherever Google Fonts cannot be reached. The template's loader sees #faces and fetches nothing
{
  const fd = path.join(root, 'xhs', 'fonts');
  const css = fs.readFileSync(path.join(fd, 'fonts.css'), 'utf8').replace(/\/\*[\s\S]*?\*\/\s*/g, '')
    .replace(/url\(\.\/([\w.-]+\.woff2)\)/g, (_, f) => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(fd, f)).toString('base64') + ')');
  if (!tpl.includes('<style>')) throw new Error('template.html: no <style> to put the faces before');
  tpl = tpl.replace('<style>', () => '<style id="faces">' + css.trim() + '</style>\n<style>');
  const notices = fs.readdirSync(fd).filter(file => /^OFL-.*\.txt$/.test(file)).sort();
  tpl += '\n<!--\n' + notices.map(file => fs.readFileSync(path.join(fd, file), 'utf8').trim()).join('\n\n') + '\n-->\n';
}
const out = tpl.replace('/*__JS__*/', () => js);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
// the page the site serves (dist/index.html) carries the code without its comments and spaces: a phone reads 2.6 MB of script before the
// first line runs, and two fifths of it is the commentary. The names are left as they are (no renaming), so the code runs exactly as written.
// dist/dev.html keeps every comment, for reading and for the tools. Set MIN=0 to skip minification.
let outMin = out;
if (process.env.MIN !== '0') {
  const { code } = transformSync(js, {
    minifyWhitespace: true, minifySyntax: true, charset: 'utf8', legalComments: 'none',
  });
  outMin = tpl.replace('/*__JS__*/', () => code);
}
fs.writeFileSync(path.join(root, 'dist', 'index.html'), outMin);
// dev variant with a full html skeleton (the artifact host adds its own)
fs.writeFileSync(path.join(root, 'dist', 'dev.html'), '<!doctype html><html><head><meta charset="utf-8"></head><body>' + out + '</body></html>');
// Cloudflare publishes the game pages. Local screenshots can also live in dist/.
fs.writeFileSync(path.join(root, 'dist', '.assetsignore'), '*\n!index.html\n!dev.html\n');
console.log('built', (outMin.length / 1024).toFixed(1) + ' KB (dev.html ' + (out.length / 1024).toFixed(1) + ' KB)', files.length, 'files', 'left out', stripped.n, 'native blocks');
