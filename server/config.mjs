// Reads config.json and stops with a clear message when something is missing.
import fs from 'node:fs';

export function checkConfig(c) {
  const errors = [];
  for (const k of ['title', 'company', 'charity', 'organiser', 'url']) if (!c[k] || typeof c[k] !== 'string') errors.push(`"${k}" is missing`);
  if (!['en', 'nl', 'pt'].includes(c.language)) errors.push('"language" must be "en", "nl" or "pt"');
  for (const k of ['opensAt', 'closesAt']) {
    // without a time zone, the server's own zone would decide when the game opens
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?(Z|[+-]\d\d:\d\d)$/.test(c[k] || '') || Number.isNaN(Date.parse(c[k]))) errors.push(`"${k}" must look like 2027-03-19T08:00:00+01:00 (with the time zone)`);
  }
  if (Date.parse(c.closesAt) <= Date.parse(c.opensAt)) errors.push('"closesAt" must be after "opensAt"');
  if (typeof c.resultsNeedCode !== 'boolean') errors.push('"resultsNeedCode" must be true or false');
  if (errors.length) throw new Error('config.json: ' + errors.join('; '));
  return c;
}

export function loadConfig(file) {
  let c;
  try { c = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`config.json can't be read: ${e.message}`); }
  return checkConfig(c);
}
