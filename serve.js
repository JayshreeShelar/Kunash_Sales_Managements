#!/usr/bin/env node
/* =====================================================================
   serve.js - zero-dependency static server + /api reverse proxy.

   Why: the Spring Boot backend has no CORS configuration, so a browser blocks
   calls from a page served on another port (e.g. VS Code Live Server :5500).
   This script serves the frontend AND forwards every /api/* request to the
   backend, so the browser sees one origin and no backend change is needed.

   Usage:   node serve.js
   Options: PORT=3000  BACKEND_URL=http://localhost:9093  node serve.js
   ===================================================================== */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = parseInt(process.env.PORT || '3000', 10);
const BACKEND = new URL(process.env.BACKEND_URL || 'http://localhost:9093');
const ROOT = __dirname;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2'
};

function proxy(req, res) {
  const lib = BACKEND.protocol === 'https:' ? require('https') : http;
  const headers = Object.assign({}, req.headers, { host: BACKEND.host });
  delete headers.origin; delete headers.referer;
  const up = lib.request({ hostname: BACKEND.hostname, port: BACKEND.port || (BACKEND.protocol === 'https:' ? 443 : 80), path: req.url, method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on('error', (e) => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, message: 'Cannot reach the backend at ' + BACKEND.origin + ' (' + e.code + '). Is the Spring Boot application running?', data: null }));
  });
  req.pipe(up);
}

function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/login.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer((req, res) => (req.url.startsWith('/api/') ? proxy(req, res) : serveStatic(req, res)))
  .listen(PORT, () => {
    console.log('Kunash Sales frontend  ->  http://localhost:' + PORT);
    console.log('Proxying /api/*        ->  ' + BACKEND.origin);
  });
