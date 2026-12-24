// Turns photos and drawings into a game.
//
//   npm run prepare-game
//
// Reads   input/photos/First Last.jpg     one photo per colleague
//         input/drawings/First Last.png   the scanned drawings, with the same names
//         input/players.csv               made for you on the first run; edit it, then run again
// Writes  private/game.json, media/       players and answer key; pictures with random names, no metadata
//         private/messages.txt, codes.csv a ready-to-send message and code per player
//         private/admin.txt               the organiser's code
//
// Running it again is safe: codes and picture ids stay the same.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { loadConfig } from '../server/config.mjs';
import { parseCsv, toCsv } from './csv.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? path.resolve(process.argv[i + 1]) : d; };
const IN = arg('--input', path.join(ROOT, 'input')), OUT = arg('--output', path.join(ROOT, 'private'));
const FIELDS = ['name', 'plays', 'decoy', 'bonus', 'can_win', 'language'];
const WORDS = 'FOX OWL BEAR WOLF LYNX HARE SEAL CROW DEER FROG GOAT HAWK KOALA LION MOLE MOOSE NEWT ORCA PANDA PUMA RAVEN ROBIN SWAN TIGER TOAD WREN YAK ZEBRA BISON CAMEL CRANE EAGLE GECKO HERON IBIS LLAMA OTTER QUAIL SHARK SLOTH'.split(' ');

function stop(message) { console.error(message); process.exit(1); }
let config; try { config = loadConfig(path.join(ROOT, 'config.json')); } catch (e) { stop(e.message); }

// "First Last" -> file. NFC, because macOS and Windows store é in file names differently.
function byName(folder) {
  const out = new Map();
  for (const f of fs.readdirSync(folder).sort()) {
    const { name, ext } = path.parse(f);
    if (!/^\.(jpe?g|png|webp)$/i.test(ext)) continue;
    const n = name.normalize('NFC').trim();
    if (out.has(n)) stop(`Two files for "${n}" in ${folder}. Keep one.`);
    out.set(n, path.join(folder, f));
  }
  return out;
}
const yes = (v, d) => { const s = String(v ?? '').trim().toLowerCase(); return s === '' ? d : ['1', 'y', 'yes', 'ja', 'sim', 'true', 'x'].includes(s); };

const photoDir = path.join(IN, 'photos'), drawingDir = path.join(IN, 'drawings');
if (!fs.existsSync(photoDir) || !fs.existsSync(drawingDir)) {
  fs.mkdirSync(photoDir, { recursive: true }); fs.mkdirSync(drawingDir, { recursive: true });
  console.log('Made input/photos and input/drawings. Put the files in, named "First Last.jpg", and run this again.');
  process.exit(0);
}
const photos = byName(photoDir), drawings = byName(drawingDir);
const csvFile = path.join(IN, 'players.csv');
const rows = new Map(fs.existsSync(csvFile) ? parseCsv(fs.readFileSync(csvFile, 'utf8')).map(r => [String(r.name || '').normalize('NFC').trim(), r]).filter(([n]) => n) : []);

const names = [...photos.keys()].filter(n => drawings.has(n));
if (names.length < 2) stop('A game needs at least 2 people with a photo and a drawing. The two files need exactly the same name.');

// earlier run: keep ids and codes that were already handed out
const gameFile = path.join(OUT, 'game.json'), old = new Map();
if (fs.existsSync(gameFile)) { const g = JSON.parse(fs.readFileSync(gameFile, 'utf8')); for (const p of [...g.players, ...g.guessersOnly, ...g.decoys]) old.set(p.name, p); }
const used = new Set([...old.values()].map(p => p.code).filter(Boolean));
const rid = () => crypto.randomBytes(12).toString('hex');
function newCode() {
  for (;;) { const c = `${WORDS[crypto.randomInt(WORDS.length)]}-${crypto.randomInt(10000, 100000)}`; if (!used.has(c)) { used.add(c); return c; } }
}

const MEDIA = path.join(OUT, 'media');
fs.rmSync(MEDIA, { recursive: true, force: true }); fs.mkdirSync(MEDIA, { recursive: true });
// square, upright, re-encoded: file names, camera data and location are gone
async function save(src, id, size, gray) {
  let im = sharp(src).rotate().flatten({ background: '#fff' }).resize(size, size, { fit: 'cover' });
  if (gray) im = im.grayscale();
  try { await im.jpeg({ quality: 86 }).toFile(path.join(MEDIA, id + '.jpg')); } catch (e) { stop(`Can't read ${src}: ${e.message}`); }
}

const players = [], guessersOnly = [], decoys = [], left = [];
for (const n of [...photos.keys()].sort((a, b) => a.localeCompare(b))) {
  const r = rows.get(n) || {}, o = old.get(n) || {}, draws = drawings.has(n);
  const plays = yes(r.plays, draws), base = { id: o.id || rid(), name: n, face: o.face || rid() };
  const lang = ['en', 'nl', 'pt'].includes(String(r.language || '').trim()) ? r.language.trim() : undefined;
  const code = () => o.code || newCode();
  if (draws) {
    const p = { ...base, drawing: o.drawing || rid(), bonus: Math.max(0, parseInt(r.bonus, 10) || 0), guesses: plays, canWin: yes(r.can_win, true), lang, code: plays ? code() : null };
    await save(drawings.get(n), p.drawing, 720, true); players.push(p);
  } else if (plays) guessersOnly.push({ ...base, guesses: true, canWin: yes(r.can_win, true), lang, code: code() });
  else if (yes(r.decoy, false)) decoys.push(base);
  else { left.push(n); continue; }
  await save(photos.get(n), base.face, 640, false);
}

fs.writeFileSync(gameFile, JSON.stringify({ players, guessersOnly, decoys }, null, 1));
const secretFile = path.join(OUT, 'secret.txt'), adminFile = path.join(OUT, 'admin.txt');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'));
if (!fs.existsSync(adminFile)) fs.writeFileSync(adminFile, 'ADMIN-' + crypto.randomBytes(8).toString('hex').toUpperCase());

// players.csv: one row per photo, what you filled in stays
const all = [...new Set([...rows.keys(), ...photos.keys()])].sort((a, b) => a.localeCompare(b));
const csvRows = all.map(n => { const r = rows.get(n) || {}, d = drawings.has(n); return { name: n, plays: r.plays || (d ? '1' : '0'), decoy: r.decoy || '0', bonus: r.bonus || '0', can_win: r.can_win || '1', language: r.language || '' }; });
// Excel uses ; in Dutch and Portuguese settings
const sep = config.language === 'en' ? ',' : ';';
fs.writeFileSync(csvFile, toCsv(FIELDS, csvRows, sep));

const coded = players.concat(guessersOnly).filter(p => p.code);
fs.writeFileSync(path.join(OUT, 'codes.csv'), toCsv(['name', 'code'], coded, sep));
const LOCALE = { en: 'en-GB', nl: 'nl-BE', pt: 'pt-PT' };
const zone = config.opensAt.match(/([+-]\d\d:\d\d)$/)?.[1] || '+00:00';
const local = iso => new Date(Date.parse(iso) + (zone[0] === '-' ? -1 : 1) * (+zone.slice(1, 3) * 60 + +zone.slice(4)) * 60e3);   // the clock time as written in config.json
const fmt = (iso, lang, o) => local(iso).toLocaleString(LOCALE[lang], { timeZone: 'UTC', ...o });
const DAY = { weekday: 'long', day: 'numeric', month: 'long' }, TIME = { hour: '2-digit', minute: '2-digit' };
const sameDay = fmt(config.opensAt, 'en', DAY) === fmt(config.closesAt, 'en', DAY);
fs.writeFileSync(path.join(OUT, 'messages.txt'), coded.map(p => {
  const lang = p.lang || config.language;
  const v = { first: p.name.split(' ')[0], code: p.code, url: config.url, title: config.title, charity: config.charity, organiser: config.organiser,
    drawings: players.length, faces: players.length + guessersOnly.length + decoys.length,
    opens: `${fmt(config.opensAt, lang, DAY)}, ${fmt(config.opensAt, lang, TIME)}`, closes: (sameDay ? '' : fmt(config.closesAt, lang, DAY) + ', ') + fmt(config.closesAt, lang, TIME) };
  return `TO: ${p.name}\n\n` + fs.readFileSync(path.join(ROOT, 'messages', lang + '.txt'), 'utf8').replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
}).join('\n' + '-'.repeat(60) + '\n\n'));

const list = a => a.join(', ');
console.log(`${players.length} drawings, ${coded.length} players with a code, ${decoys.length} decoys.`);
if (left.length) console.log(`Not in the game (photo, but no drawing): ${list(left)}.\n  To add them, set plays or decoy to 1 in input/players.csv. Only with their OK.`);
const noPhoto = [...drawings.keys()].filter(n => !photos.has(n));
if (noPhoto.length) console.log(`WARNING, drawing without a photo, NOT in the game: ${list(noPhoto)}. Check the spelling.`);
const unknown = [...rows.keys()].filter(n => !photos.has(n));
if (unknown.length) console.log(`WARNING, in players.csv but no photo: ${list(unknown)}.`);
if (/example\.com/.test(config.url)) console.log('WARNING, "url" in config.json is still the example address, and it is in every message. Fill in the real one and run this again. The codes stay the same.');
console.log('Codes and messages: private/messages.txt. Your organiser code: private/admin.txt.');
