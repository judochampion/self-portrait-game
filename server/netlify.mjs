// The game as one Netlify Function. tools/build-netlify.mjs puts it together with data.mjs
// (players, codes and pictures), so none of that is ever a public file.
import { getStore } from '@netlify/blobs';
import { createApp } from './app.mjs';
import { CONFIG, PLANNED, GAME, SECRET, ADMIN, MEDIA, STORE, TEST } from './data.mjs';

export const config = { path: ['/api/*', '/media/*'] };

// Answers are kept in Frankfurt. Without a region, Netlify keeps them in Ohio (US).
const blobs = () => getStore({ name: STORE, consistency: 'strong', region: 'eu-central-1' });
const store = {
  get: k => blobs().get(k, { type: 'json' }),
  set: (k, v) => blobs().setJSON(k, v),
  delete: k => blobs().delete(k),
  list: async prefix => (await blobs().list({ prefix })).blobs.map(b => b.key),
};
const handle = createApp({ config: CONFIG, planned: PLANNED, game: GAME, secret: SECRET, admin: ADMIN, media: id => Buffer.from(MEDIA[id], 'base64'), store, test: TEST });

export default (req, ctx) => handle(req, ctx?.ip);
