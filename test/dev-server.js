// Local preview: node test/dev-server.js, then open http://localhost:3000
// On Vercel this file is not used; Vercel serves /public and /api itself.
const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };
const api = { '/api/recommend': require('../api/recommend'), '/api/choose': require('../api/choose') };

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (api[url]) {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      try { req.body = raw ? JSON.parse(raw) : {}; } catch (e) { req.body = {}; }
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
      api[url](req, res);
    });
    return;
  }
  const file = path.join(__dirname, '..', 'public', url === '/' ? 'index.html' : path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
  fs.readFile(file, (err, buf) => {
    if (err) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(buf);
  });
}).listen(3000, () => console.log('Eat This preview on http://localhost:3000'));
