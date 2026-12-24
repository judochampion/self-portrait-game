// Runs the game on this computer or on a company server, with plain Node.
//
//   npm run demo                      made-up players, open now, nothing is saved
//   npm run demo:results              the same players, already played: shows the results
//   npm start                         the real game, open between opensAt and closesAt
//   npm start -- --open-now           test the real game: open for 8 hours, from now
//   npm start -- --closed-now         test the results screen
//
// Options: --port 8091   --host 0.0.0.0 (let colleagues on the network in)
//          --behind-proxy (an https proxy in front: trust its X-Forwarded-For, use secure cookies)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';
import { loadConfig } from './config.mjs';
import { fileStore, memoryStore } from './stores.mjs';
import { demoAnswers } from '../demo/answers.mjs';

const args = process.argv.slice(2);
const has = k => args.includes(k);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEMO = has('--demo'), PROXY = has('--behind-proxy');
const PORT = +arg('--port', 8091), HOST = arg('--host', '127.0.0.1');
const DATA = path.join(ROOT, DEMO ? 'demo' : 'private');
const PUBLIC = path.join(ROOT, 'public');

function stop(message) { console.error(message); process.exit(1); }

let config;
try { config = loadConfig(path.join(ROOT, 'config.json')); } catch (e) { stop(e.message); }
if (!fs.existsSync(path.join(DATA, 'game.json'))) stop('No game yet. Run "npm run prepare-game" first, or try "npm run demo".');

const planned = config, HOUR = 3600e3, now = Date.now(), iso = ms => new Date(ms).toISOString();
const closedNow = has('--closed-now'), openNow = has('--open-now') || (DEMO && !closedNow);
if (openNow) config = { ...config, opensAt: iso(now - 1000), closesAt: iso(now + 8 * HOUR) };
if (closedNow) config = { ...config, opensAt: iso(now - 8 * HOUR), closesAt: iso(now - 1000) };

const read = f => fs.readFileSync(path.join(DATA, f), 'utf8').trim();
const game = JSON.parse(read('game.json'));
const admin = DEMO ? 'ADMIN-DEMO' : read('admin.txt');
const handle = createApp({
  config, planned, game, admin,
  secret: DEMO ? 'demo' : read('secret.txt'),
  media: id => fs.promises.readFile(path.join(DATA, 'media', id + '.jpg')),
  store: DEMO ? memoryStore(closedNow ? demoAnswers(game) : {}) : fileStore(path.join(DATA, 'state.json')),
  secureCookie: PROXY,
  test: openNow || closedNow,
});

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const PAGES = { '/': 'index.html', '/admin': 'admin.html', '/sheet': 'sheet.html', '/poster': 'poster.html' };

function serveFile(res, urlPath) {
  const file = path.resolve(PUBLIC, PAGES[urlPath] || '.' + path.posix.normalize(urlPath));
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" });
  res.end(fs.readFileSync(file));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > 64 * 1024) { reject(new Error('Request too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let p; try { p = decodeURIComponent(url.pathname); } catch { p = '/404'; }
    if (!p.startsWith('/api/') && !p.startsWith('/media/')) return serveFile(res, p);
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(url, { method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'), body: hasBody ? await readBody(req) : undefined });
    const ip = (PROXY && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
    const r = await handle(request, ip);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.on('error', e => stop(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Try: --port ${PORT + 1}` : e.message));
server.listen(PORT, HOST, () => {
  console.log(`\n${config.title}: http://localhost:${PORT}`);
  console.log(`Organiser page:   http://localhost:${PORT}/admin   code: ${admin}`);
  console.log(`Printables:       http://localhost:${PORT}/sheet and /poster`);
  console.log(`Open from ${config.opensAt} to ${config.closesAt}`);
  if (DEMO) console.log(`\nLog in with one of these demo codes:\n${game.players.concat(game.guessersOnly).map(p => `  ${p.code}  ${p.name}`).join('\n')}`);
});
