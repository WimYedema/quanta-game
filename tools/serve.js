#!/usr/bin/env node
/* A small web server for this folder: the game reads its levels from files, which a browser only allows over http. npm start */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), port = +process.argv[2] || 8000;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
http.createServer((q, s) => {
  let f; try { f = path.join(R, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))); } catch (e) { s.writeHead(400).end(); return; }
  if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(R + path.sep)) { s.writeHead(403).end(); return; }
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404).end('not found'); return; } s.writeHead(200, { 'content-type': (TYPE[path.extname(f)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' }); s.end(d); });
}).listen(port, '127.0.0.1', () => console.log(`the game: http://localhost:${port}/\nthe editor: http://localhost:${port}/editor.html`));
