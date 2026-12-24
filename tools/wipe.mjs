// Deletes everything personal from this computer: input/ and private/.
//   npm run wipe -- --yes
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirs = ['input', 'private'].filter(d => fs.existsSync(path.join(ROOT, d)));
if (!dirs.length) console.log('Nothing to delete.');
else if (!process.argv.includes('--yes')) console.log(`This deletes ${dirs.join(' and ')} for good: photos, drawings, names, codes and answers.\nSure? Run: npm run wipe -- --yes`);
else {
  for (const d of dirs) fs.rmSync(path.join(ROOT, d), { recursive: true, force: true });
  console.log(`Deleted ${dirs.join(' and ')}. Used Netlify? Delete the project there too.`);
}
