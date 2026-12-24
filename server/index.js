// Runs the site and the Wardrobe on your computer.   npm start   |   npm run phone  (also open it from your phone on the same Wi-Fi)
import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { randomInt } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, build } from './build.js';
import { createApp } from './app.js';
import { createAuth } from './auth.js';
import { diskStore } from './store-disk.js';
import { publisher } from './publish.js';

const lan = process.argv.includes('--phone'), want = Number(process.env.PORT) || 4321, SITE = join(ROOT, 'site');
const code = lan ? process.env.WARDROBE_PASSWORD || String(randomInt(1e8)).padStart(8, '0') : '';
const app = createApp({ store: diskStore(ROOT), auth: createAuth(lan ? { password: code } : { open: true }), publisher: publisher(ROOT) });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8' };

async function files(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) { res.statusCode = 405; return res.end(); }
  let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.statusCode = 400; return res.end(); }
  let file = normalize(join(SITE, path)); if (file !== SITE && !file.startsWith(SITE + sep)) { res.statusCode = 403; return res.end(); }
  let s = await stat(file).catch(() => null);
  if (s?.isDirectory()) { if (!path.endsWith('/')) { res.writeHead(302, { location: path + '/' }); return res.end(); } file = join(file, 'index.html'); s = await stat(file).catch(() => null); }
  if (!s) { file = join(SITE, '404.html'); s = await stat(file).catch(() => null); res.statusCode = 404; if (!s) return res.end('Not found'); }
  res.setHeader('content-type', TYPES[extname(file).toLowerCase()] || 'application/octet-stream'); res.setHeader('cache-control', 'no-cache'); res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('accept-ranges', 'bytes');
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); let a = 0, b = s.size - 1;
  if (m && (m[1] || m[2]) && res.statusCode !== 404) { a = m[1] ? Number(m[1]) : Math.max(0, s.size - Number(m[2])); b = m[1] && m[2] ? Math.min(b, Number(m[2])) : b; if (a > b) { res.writeHead(416, { 'content-range': `bytes */${s.size}` }); return res.end(); } res.statusCode = 206; res.setHeader('content-range', `bytes ${a}-${b}/${s.size}`); }
  res.setHeader('content-length', Math.max(0, b - a + 1)); if (req.method === 'HEAD' || !s.size) return res.end();
  createReadStream(file, { start: a, end: b }).on('error', () => res.destroy()).pipe(res);
}
const server = http.createServer((req, res) => {
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (!lan && !['localhost', '127.0.0.1', '[::1]'].includes(host)) { res.statusCode = 403; return res.end('Open http://localhost instead.'); } // stops other websites reaching in through your browser
  (req.url.startsWith('/api/') ? app(req, res) : files(req, res)).catch(e => { console.error(e); if (!res.headersSent) res.statusCode = 500; res.end(); });
});
const open = url => { if (process.env.NO_OPEN) return; const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); };
function listen(port, left = 10) {
  server.once('error', e => { if (e.code === 'EADDRINUSE' && left) listen(port + 1, left - 1); else { console.error(`Could not start: ${e.message}`); process.exit(1); } });
  server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`\n  Your site      http://localhost:${port}/\n  The Wardrobe   http://localhost:${port}/wardrobe/`);
    if (lan) { const ip = Object.values(networkInterfaces()).flat().find(n => n.family === 'IPv4' && !n.internal)?.address; console.log(`\n  On your phone  http://${ip || 'your-computer'}:${port}/wardrobe/\n  Password       ${code}\n\n  Use this on your own Wi-Fi only.`); }
    console.log('\n  Keep this window open while you work. Close it to stop.\n'); open(`http://localhost:${port}/wardrobe/`);
  });
}
await build(); listen(want);
