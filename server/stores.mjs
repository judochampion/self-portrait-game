// Where answers and sessions are kept when the game runs on your own computer or server.
import fs from 'node:fs';

export function memoryStore(initial = {}) {
  const m = new Map(Object.entries(initial));
  const copy = v => (v === undefined ? null : structuredClone(v));
  return {
    get: async k => copy(m.get(k)),
    set: async (k, v) => { m.set(k, copy(v)); },
    delete: async k => { m.delete(k); },
    list: async prefix => [...m.keys()].filter(k => k.startsWith(prefix)),
    dump: () => Object.fromEntries(m),
  };
}

// One JSON file, replaced in one step, so a crash never leaves a half-written file.
export function fileStore(file) {
  const m = memoryStore(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
  const save = () => { fs.writeFileSync(file + '.tmp', JSON.stringify(m.dump(), null, 1)); fs.renameSync(file + '.tmp', file); };
  return { ...m, set: async (k, v) => { await m.set(k, v); save(); }, delete: async k => { await m.delete(k); save(); } };
}
