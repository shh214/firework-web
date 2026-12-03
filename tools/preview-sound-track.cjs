// Local-only static preview, including byte-range requests for the MP3 clips.
// Run: node tools/preview-sound-track.cjs [port]
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const port = Number(process.argv[2] || 8013);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end(); return; }
  if (pathname.includes('\0') || pathname.split(/[\\/]/).some(part => part.startsWith('.'))) {
    response.writeHead(403).end(); return;
  }
  const previousPath = '/us-fireworks-scroll-three';
  if (pathname === '/fireworks-atlas' || pathname === previousPath || pathname.startsWith(previousPath + '/')) {
    const target = new URL(request.url, 'http://localhost');
    target.pathname = pathname.replace(previousPath, '/fireworks-atlas');
    if (target.pathname === '/fireworks-atlas') target.pathname += '/';
    response.writeHead(301, { Location: target.pathname + target.search }).end();
    return;
  }
  if (pathname === '/') {
    response.writeHead(302, { Location: '/fireworks-atlas/?scene=cities&preview=sound-track' }).end(); return;
  }
  let file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const stat = fs.statSync(file);
    if (!stat.isFile()) { response.writeHead(404).end(); return; }
    const headers = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
    let start = 0, end = stat.size - 1, status = 200;
    if (request.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
      if (!match || (!match[1] && !match[2])) { response.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }).end(); return; }
      if (match[1]) { start = Number(match[1]); if (match[2]) end = Math.min(end, Number(match[2])); }
      else start = Math.max(0, stat.size - Number(match[2]));
      if (start > end || start >= stat.size) { response.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }).end(); return; }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length'] = end - start + 1;
    response.writeHead(status, headers);
    if (request.method === 'HEAD') response.end();
    else {
      const stream = fs.createReadStream(file, { start, end });
      stream.on('error', () => response.destroy());
      response.on('close', () => stream.destroy());
      stream.pipe(response);
    }
  } catch { response.writeHead(404).end('Not found'); }
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Sound-track preview: http://127.0.0.1:${port}/fireworks-atlas/?scene=cities&preview=sound-track`);
});
