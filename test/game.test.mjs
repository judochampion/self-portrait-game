import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createApp } from '../server/app.mjs';
import { checkConfig, loadConfig } from '../server/config.mjs';
import { memoryStore } from '../server/stores.mjs';
import { parseCsv, toCsv } from '../tools/csv.mjs';

const root = new URL('..', import.meta.url);
const game = JSON.parse(fs.readFileSync(new URL('demo/game.json', root)));
const base = loadConfig(new URL('config.json', root));
const iso = min => new Date(Date.now() + min * 60e3).toISOString();
const [a, b, c, d] = game.players, [guest] = game.guessersOnly, [decoy] = game.decoys;

function app(from, to, extra = {}, store = memoryStore()) {
  const handle = createApp({ config: { ...base, opensAt: iso(from), closesAt: iso(to), ...extra }, game, secret: 's', admin: 'ADMIN-1', media: async () => Buffer.from('jpg'), store });
  const client = () => {
    let cookie = '';
    return async (method, path, body, ip) => {
      const r = await handle(new Request('http://x' + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined }), ip);
      if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
      const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
      return { status: r.status, body: j };
    };
  };
  return { client, store };
}

test('a full game: log in, link, stop the clock, see the results', async () => {
  const { client, store } = app(-10, 10);
  const me = client();
  assert.equal((await me('POST', '/api/login', { code: a.code.toLowerCase() })).status, 200);
  assert.equal((await me('GET', `/media/${b.drawing}.jpg`)).status, 403, 'no pictures before Start');
  const board = (await me('POST', '/api/board')).body;
  assert.equal(board.drawings.length, 4); assert.equal(board.faces.length, 8);
  assert.ok(!JSON.stringify(board.drawings).includes('name'), 'the board must not say who drew what');
  assert.equal((await me('GET', `/media/${b.drawing}.jpg`)).status, 200);
  assert.equal((await me('PUT', '/api/links', { links: { [b.drawing]: b.face, [c.drawing]: b.face } })).status, 400, 'a face can be used once');
  assert.equal((await me('PUT', '/api/links', { links: { [b.drawing]: b.face, [c.drawing]: decoy.face } })).status, 200);
  assert.equal((await me('POST', '/api/done')).status, 200);
  assert.equal((await me('PUT', '/api/links', { links: {} })).status, 409, 'closed after I\'m done');
  assert.equal((await me('GET', '/api/results')).status, 403, 'no results while the game is open');

  const late = app(-20, -1, {}, store).client();
  assert.equal((await late('GET', '/api/results')).status, 401, 'results need a code');
  await late('POST', '/api/login', { code: guest.code });
  const r = (await late('GET', '/api/results')).body;
  assert.deepEqual(r.winners.eye, [a.name]);
  assert.equal(r.eye[0].right, 2, 'one right link plus the own drawing');
  assert.equal(r.portraits.find(x => x.name === b.name).recognised, 1);
  assert.equal(r.portraits.find(x => x.name === a.name).score, a.bonus + 1);
});

test('results can be public if you choose so', async () => {
  const me = app(-20, -1, { resultsNeedCode: false }).client();
  assert.equal((await me('GET', '/api/results')).status, 200);
  assert.equal((await me('GET', `/media/${a.face}.jpg`)).status, 404, 'pictures still need a code');
});

test('before opening time there is no board', async () => {
  const me = app(5, 10).client();
  await me('POST', '/api/login', { code: a.code });
  assert.equal((await me('POST', '/api/board')).status, 403);
});

test('only the organiser sees the organiser page', async () => {
  const { client } = app(-10, 10), player = client(), organiser = client();
  await player('POST', '/api/login', { code: a.code });
  assert.equal((await player('GET', '/api/admin')).status, 403);
  await organiser('POST', '/api/login', { code: 'ADMIN-1' });
  assert.equal((await organiser('GET', '/api/admin')).body.progress.length, 6);
});

test('guessing codes gets you blocked, per address', async () => {
  const me = app(-10, 10).client();
  for (let i = 0; i < 30; i++) assert.equal((await me('POST', '/api/login', { code: 'FOX-0' }, '1.1.1.1')).status, 401);
  assert.equal((await me('POST', '/api/login', { code: a.code }, '1.1.1.1')).status, 429);
  assert.equal((await me('POST', '/api/login', { code: a.code }, '2.2.2.2')).status, 200);
});

test('config mistakes are explained', () => {
  assert.throws(() => checkConfig({ ...base, opensAt: '2027-03-19 08:00' }), /time zone/);
  assert.throws(() => checkConfig({ ...base, closesAt: base.opensAt }), /after/);
});

test('players.csv survives Excel', () => {
  assert.deepEqual(parseCsv('\uFEFFname;plays\r\n"Zoë ""Z"" Test";1\r\n;\r\n'), [{ name: 'Zoë "Z" Test', plays: '1' }]);
  assert.deepEqual(parseCsv(toCsv(['name', 'x'], [{ name: 'A, B', x: 1 }])), [{ name: 'A, B', x: '1' }]);
});
