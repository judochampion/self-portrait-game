// The game's API, for any host. createApp() returns handle(Request, ip) -> Response.
// server/local.mjs runs it with plain Node, server/netlify.mjs as a Netlify Function.
//
// Security, in short:
// - The browser never gets the answer key: drawings and faces have separate random ids,
//   and only the server knows which drawing belongs to which face.
// - Photos and drawings are only served to a logged-in player, never as public files.
// - Every player gets their own shuffled order.
// - Wrong codes are rate-limited per IP address. Sessions are random HttpOnly cookies.
import crypto from 'node:crypto';
import { score, finishAt, closedAfterDone, reveal } from './score.mjs';

const norm = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const iso = ms => new Date(ms).toISOString();
// A whole office often shares one IP address, so leave room for honest typos.
const MAX_FAILS = 30, FAIL_WINDOW_MS = 10 * 60e3;

// game: { players, guessersOnly, decoys }   store: { get, set, delete, list(prefix) }, all async
// media(id): the JPEG bytes   secureCookie: true behind https
// planned: the opening hours to print on the poster, when a test runs at other hours
export function createApp({ config, game, secret: SECRET, admin: ADMIN, media: mediaOf, store: st, secureCookie = true, test = false, planned = config }) {
const opensAt = Date.parse(config.opensAt), closesAt = Date.parse(config.closesAt);
const SECURE = secureCookie ? '; Secure' : '';
const only = game.guessersOnly || [];
const people = game.players.concat(only);
const byCode = new Map(people.filter(p => p.code).map(p => [norm(p.code), p]));
const byId = new Map(people.map(p => [p.id, p]));
const drawingIds = new Set(game.players.map(p => p.drawing));
const decoys = game.decoys || [];
const faceIds = new Set(people.map(p => p.face).concat(decoys.map(d => d.face)));
const toLink = p => game.players.length - (p.drawing ? 1 : 0);
const mediaIds = new Set([...drawingIds, ...faceIds]);
const phase = (now = Date.now()) => (now < opensAt ? 'before' : now >= closesAt ? 'closed' : 'open');
const site = { title: config.title, company: config.company, charity: config.charity, language: config.language, organiser: config.organiser, url: config.url, resultsNeedCode: config.resultsNeedCode, opensAt: planned.opensAt, closesAt: planned.closesAt, sheet: config.sheet || {} };

const getJSON = async k => (await st.get(k)) || null;

// ---- per-player stable shuffle -------------------------------
function shuffled(list, seedText) {
  const h = crypto.createHmac('sha256', SECRET).update(seedText).digest();
  let s = h.readUInt32LE(0) || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
  return a;
}

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({}, SEC_HEADERS, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers) });
}
function text(status, t) {
  return new Response(t, { status, headers: Object.assign({}, SEC_HEADERS, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }) });
}
function cookieSid(req) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/);
  return m ? m[1] : null;
}
async function readBody(req) {
  const t = await req.text();
  if (t.length > 64 * 1024) throw new Error('too big');
  return JSON.parse(t || '{}');
}
const ipKey = ip => 'f/' + crypto.createHash('sha256').update(SECRET + ':' + ip).digest('hex').slice(0, 32);

function timeOf(s) {
  const end = finishAt(s);
  return s.firstSeenAt && s.lastChangeAt && end ? Date.parse(end) - Date.parse(s.firstSeenAt) : null;
}

async function allStates() {
  const out = {};
  await Promise.all((await st.list('p/')).map(async k => { out[k.slice(2)] = await getJSON(k); }));
  return { players: out };
}

async function meOf(sess) {
  const base = { phase: phase(), opensAt: iso(opensAt), closesAt: iso(closesAt), test, site, total: game.players.length, faces: people.length + decoys.length };
  if (!sess) return Object.assign(base, { loggedIn: false });
  if (sess.admin) return Object.assign(base, { loggedIn: true, admin: true, name: 'Organiser' });
  const p = byId.get(sess.pid), s = (await getJSON('p/' + p.id)) || {};
  return Object.assign(base, { loggedIn: true, name: p.name, lang: p.lang || config.language, started: !!s.firstSeenAt });
}

async function api(req, route, ip) {
  const m = req.method;
  const sid = cookieSid(req);
  const sess = sid ? await getJSON('s/' + sid) : null;

  if (route === 'me' && m === 'GET') return json(200, await meOf(sess));

  if (route === 'login' && m === 'POST') {
    const fk = ipKey(ip);
    const f = await getJSON(fk);
    if (f && f.n >= MAX_FAILS && f.until > Date.now()) return json(429, { error: 'Too many wrong codes. Try again in 10 minutes.' });
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) return json(415, { error: 'JSON only' });
    let b; try { b = await readBody(req); } catch (e) { return json(400, { error: 'Bad request' }); }
    const code = norm(b.code);
    const p = byCode.get(code);
    const a = norm(ADMIN);
    const isAdmin = code.length > 0 && code.length === a.length && crypto.timingSafeEqual(Buffer.from(code), Buffer.from(a));
    if (!p && !isAdmin) {
      const nf = !f || f.until < Date.now() ? { n: 1, until: Date.now() + FAIL_WINDOW_MS } : { n: f.n + 1, until: f.until };
      await st.set(fk, nf);
      return json(401, { error: 'That code is not right. Check the message with your code.' });
    }
    const newSid = crypto.randomBytes(32).toString('hex');
    const s = isAdmin ? { admin: true, at: new Date().toISOString() } : { pid: p.id, at: new Date().toISOString() };
    await st.set('s/' + newSid, s);
    return json(200, await meOf(s), { 'Set-Cookie': `sid=${newSid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=172800${SECURE}` });
  }

  if (route === 'results' && m === 'GET') {          // after closing time: winners, both rankings, all drawings
    if (phase() !== 'closed') return json(403, { error: 'Results show after closing time.' });
    if (config.resultsNeedCode && !sess) return json(401, { error: 'Log in with your code first' });
    const all = await allStates();
    const r = score(game, all);
    const rv = reveal(game, all);   // all drawings with their author, and the decoys (pictures only for logged-in players)
    const faceOf = new Map(game.players.concat(game.guessersOnly || []).map(p => [p.id, p.face]));
    const eye = r.eye.filter(x => x.canWin !== false).map(x => ({ rank: x.rank, name: x.name, right: x.right, time: x.time, face: faceOf.get(x.id) || null }));
    const portraits = r.portraits.filter(x => x.canWin !== false).map(x => ({ rank: x.rank, name: x.name, recognised: x.recognised, bonus: x.bonus, score: x.score }));
    return json(200, { winners: r.winners, eye, portraits, drawings: game.players.length, guessers: r.guessers, reveal: rv.drawings, decoys: rv.decoys, mixups: rv.mixups, stats: rv.stats });
  }

  if (route === 'logout' && m === 'POST') {
    if (sid) await st.delete('s/' + sid);
    return json(200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' + SECURE });
  }

  if (!sess) return json(401, { error: 'Log in with your code first' });

  if (route === 'admin' && m === 'GET') {
    if (!sess.admin) return json(403, { error: 'Organiser only' });
    const state = await allStates();
    const r = score(game, state);
    const progress = people.filter(p => p.guesses).map(p => {
      const s = state.players[p.id] || {};
      return { name: p.name, opened: s.firstSeenAt || null, lastChange: s.lastChangeAt || null, done: s.doneAt || null, linked: Object.keys(s.links || {}).length, toLink: toLink(p) };
    });
    return json(200, Object.assign(r, { phase: phase(), test, progress, total: game.players.length, decoys: decoys.map(d => d.name) }));
  }

  if (sess.admin) return json(403, { error: 'The organiser does not play' });
  const p = byId.get(sess.pid);
  if (!p) return json(401, { error: 'Log in with your code first' });
  const key = 'p/' + p.id;

  if (route === 'board' && m === 'POST') {
    if (phase() !== 'open') return json(403, { error: phase() === 'before' ? 'Voting has not started yet' : 'Voting is closed' });
    const s = (await getJSON(key)) || {};
    if (!s.firstSeenAt) { s.firstSeenAt = new Date().toISOString(); await st.set(key, s); }
    if (closedAfterDone(s)) return json(200, { needConfirm: true, firstSeenAt: s.firstSeenAt, lastChangeAt: s.lastChangeAt || null, doneAt: s.doneAt,
      time: timeOf(s), linked: Object.keys(s.links || {}).length, total: toLink(p), closesAt: iso(closesAt) });
    const drawings = shuffled(game.players, p.id + ':d').map(x => ({ id: x.drawing, own: x.id === p.id }));
    const faces = shuffled(people.concat(decoys), p.id + ':f').map(x => ({ id: x.face, name: x.name, own: x.id === p.id }));
    const links = Object.assign({}, s.links || {});
    if (p.drawing) links[p.drawing] = p.face;
    return json(200, { drawings, faces, links, firstSeenAt: s.firstSeenAt, lastChangeAt: s.lastChangeAt || null, doneAt: s.doneAt || null, reopenAt: s.reopenAt || null, closesAt: iso(closesAt) });
  }

  if (route === 'done' && m === 'POST') {
    if (phase() !== 'open') return json(403, { error: 'Voting is closed. Your last saved links count.' });
    const s = await getJSON(key);
    if (!s || !s.firstSeenAt) return json(409, { error: 'Open the board first' });
    if (!closedAfterDone(s)) { s.doneAt = new Date().toISOString(); await st.set(key, s); }
    return json(200, { ok: true, time: timeOf(s), doneAt: s.doneAt, lastChangeAt: s.lastChangeAt || null, linked: Object.keys(s.links || {}).length, total: toLink(p), closesAt: iso(closesAt) });
  }

  if (route === 'reopen' && m === 'POST') {
    if (phase() !== 'open') return json(403, { error: 'Voting is closed.' });
    const s = await getJSON(key);
    if (!s || !s.firstSeenAt) return json(409, { error: 'Open the board first' });
    if (closedAfterDone(s)) { s.reopenAt = new Date().toISOString(); await st.set(key, s); }
    return json(200, { ok: true, reopenAt: s.reopenAt || null });
  }

  if (route === 'result' && m === 'GET') {
    if (phase() !== 'closed') return json(403, { error: 'Your result shows after closing time.' });
    const all = await allStates();
    const mine = score(game, all).eye.find(x => x.id === p.id);
    return json(200, { right: mine ? mine.right : 0, linked: mine ? mine.linked : 0, total: game.players.length, time: mine ? mine.time : null, links: reveal(game, all, p.id).mine });
  }

  if (route === 'links' && m === 'PUT') {
    if (phase() !== 'open') return json(403, { error: 'Voting is closed. Your last saved links count.' });
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) return json(415, { error: 'JSON only' });
    let b; try { b = await readBody(req); } catch (e) { return json(400, { error: 'Bad request' }); }
    const input = b.links;
    if (!input || typeof input !== 'object' || Array.isArray(input)) return json(400, { error: 'Bad request' });
    const s = await getJSON(key);
    if (!s || !s.firstSeenAt) return json(409, { error: 'Open the board first' });
    if (closedAfterDone(s)) return json(409, { error: "You pressed I'm done. Open your links again first." });
    const clean = {}, usedFaces = new Set([p.face]);
    for (const [d, f] of Object.entries(input)) {
      if (d === p.drawing) continue;
      if (!drawingIds.has(d) || !faceIds.has(f)) return json(400, { error: 'Unknown tile' });
      if (usedFaces.has(f)) return json(400, { error: 'Each face can be used once' });
      usedFaces.add(f); clean[d] = f;
    }
    const before = JSON.stringify(Object.entries(s.links || {}).sort());
    const after = JSON.stringify(Object.entries(clean).sort());
    if (before !== after) { s.links = clean; s.lastChangeAt = new Date().toISOString(); await st.set(key, s); }
    return json(200, { ok: true, lastChangeAt: s.lastChangeAt || null, linked: Object.keys(clean).length });
  }

  return json(404, { error: 'Not found' });
}

async function media(req, id) {
  if (!mediaIds.has(id)) return text(404, 'Not found');
  const sid = cookieSid(req);
  const sess = sid ? await getJSON('s/' + sid) : null;
  if (!sess) return text(404, 'Not found');
  if (!sess.admin) {
    const s = await getJSON('p/' + sess.pid);
    const after = phase() === 'closed';   // after closing time every player may see every picture (the results reveal all)
    if (!after && (phase() !== 'open' || !s || !s.firstSeenAt || closedAfterDone(s))) return text(403, 'Not now');
  }
  return new Response(await mediaOf(id), { status: 200, headers: Object.assign({}, SEC_HEADERS, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' }) });
}

return async function handle(req, ip = 'unknown') {
  try {
    const p = new URL(req.url).pathname;
    if (p.startsWith('/api/')) return await api(req, p.slice(5), ip);
    const mm = p.match(/^\/media\/([A-Za-z0-9]{10,40})\.jpg$/);
    if (mm) return await media(req, mm[1]);
    return text(404, 'Not found');
  } catch (e) {
    console.error(e);
    return json(500, { error: 'Server error' });
  }
}
}
