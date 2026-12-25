// Serves the test build on this machine the way Cloudflare Pages does: /results is
// results.html, and an unknown page is index.html.
//
//   node e2e/serve.mjs 4331

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[2]);
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '.build');
if (!existsSync(path.join(dir, 'index.html'))) throw new Error('No test build. Run: npm run test:e2e:build');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
};

const isFile = (f) => f.startsWith(dir + path.sep) && existsSync(f) && statSync(f).isFile();

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1');
  const asked = path.join(dir, path.normalize(decodeURIComponent(pathname)));
  const file = [asked, `${asked}.html`].find(isFile) ?? (path.extname(asked) ? undefined : path.join(dir, 'index.html'));
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
