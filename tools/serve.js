// Serves the game and multiplayer rooms on http://localhost:8080.
//   npm start
//   node tools/serve.js [port]
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const attachMultiplayer = require('./multiplayer');

const root = path.resolve(__dirname, '..');
const port = +process.argv[2] || 8080;
const webDirs = new Set(['data', 'director', 'dist', 'dist-xhs', 'docs', 'human', 'src', 'test', 'xhs']);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif' };

const server = http.createServer((req, res) => {
  let p;
  try {
    p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400);
    res.end('Invalid address');
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }

  // Use the full HTML document for the game, including requests for developer mode.
  if (p === '/' || p === '/index.html' || /(?:^|\/)dev\/?$/.test(p)) p = '/dist/dev.html';
  const segments = p.slice(1).split('/');
  const allowed = webDirs.has(segments[0]) || p === '/template.html';
  if (!allowed || /[\\:\0]/.test(p) || segments.some(part => part.startsWith('.'))) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const f = path.join(root, p);
  fs.readFile(f, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end(p.startsWith('/dist/') ? 'Not built yet: run node build.js' : 'Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': types[path.extname(f)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

attachMultiplayer(server).then(() => {
  server.listen(port, () => console.log(`天空之境 http://localhost:${port}/`));
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
