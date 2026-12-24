// Puts the game together for Netlify, in private/deploy (never committed).
//
//   npm run build:netlify                          the real game
//   npm run build:netlify -- --test-minutes 60     a test: open now for 60 minutes, separate answers
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../server/config.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRIV = path.join(ROOT, 'private'), OUT = path.join(PRIV, 'deploy'), FN = path.join(OUT, 'functions', 'game');
const i = process.argv.indexOf('--test-minutes'), minutes = i >= 0 ? +process.argv[i + 1] : 0;
if (i >= 0 && !(minutes > 0)) { console.error('--test-minutes needs a number, for example: --test-minutes 60'); process.exit(1); }
if (!fs.existsSync(path.join(PRIV, 'game.json'))) { console.error('No game yet. Run "npm run prepare-game" first.'); process.exit(1); }

const planned = loadConfig(path.join(ROOT, 'config.json'));
let config = planned;
if (minutes) config = { ...config, opensAt: new Date(Date.now() - 60e3).toISOString(), closesAt: new Date(Date.now() + minutes * 60e3).toISOString() };
const read = f => fs.readFileSync(path.join(PRIV, f), 'utf8').trim();
const game = JSON.parse(read('game.json'));
const media = {};
for (const f of fs.readdirSync(path.join(PRIV, 'media'))) if (f.endsWith('.jpg')) media[f.slice(0, -4)] = fs.readFileSync(path.join(PRIV, 'media', f)).toString('base64');

fs.rmSync(path.join(OUT, 'publish'), { recursive: true, force: true });
fs.rmSync(path.join(OUT, 'functions'), { recursive: true, force: true });
fs.mkdirSync(FN, { recursive: true });
fs.cpSync(path.join(ROOT, 'public'), path.join(OUT, 'publish'), { recursive: true });
for (const [from, to] of [['netlify.mjs', 'game.mjs'], ['app.mjs', 'app.mjs'], ['score.mjs', 'score.mjs']]) fs.copyFileSync(path.join(ROOT, 'server', from), path.join(FN, to));

const data = { CONFIG: config, PLANNED: planned, GAME: game, SECRET: read('secret.txt'), ADMIN: read('admin.txt'), STORE: minutes ? 'test-' + crypto.randomBytes(4).toString('hex') : 'game', TEST: !!minutes, MEDIA: media };
fs.writeFileSync(path.join(FN, 'data.mjs'), Object.entries(data).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};\n`).join(''));

fs.writeFileSync(path.join(OUT, 'publish', '_redirects'), '/admin  /admin.html  200\n/sheet  /sheet.html  200\n/poster  /poster.html  200\n');
fs.writeFileSync(path.join(OUT, 'publish', 'robots.txt'), 'User-agent: *\nDisallow: /\n');
fs.writeFileSync(path.join(OUT, 'publish', '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  X-Robots-Tag: noindex, nofollow
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'
  Cache-Control: no-cache
`);
// The command does nothing, but without one Netlify guesses: it takes config.json for a Hugo site.
fs.writeFileSync(path.join(OUT, 'netlify.toml'), '[build]\n  command = "echo Nothing to build"\n  publish = "publish"\n  functions = "functions"\n[functions]\n  node_bundler = "esbuild"\n');

console.log(`Built private/deploy with ${Object.keys(media).length} pictures. Open from ${config.opensAt} to ${config.closesAt}${minutes ? ' (TEST: deploy WITHOUT --prod)' : ''}.`);
