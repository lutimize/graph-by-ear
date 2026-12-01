// Minimal static server for local testing: node scripts/serve.js [port]
// Listens on 127.0.0.1 only.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const port = Number(process.argv[2]) || 5178;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const allowed = new Set(['/index.html', '/styles.css', '/sw.js', '/src/core.js', '/src/lessons.js', '/src/app.js']);

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  if (!allowed.has(p)) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(path.join(root, p), (err, buf) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}).listen(port, '127.0.0.1', () => console.log(`Graph by Ear on http://127.0.0.1:${port}/`));
