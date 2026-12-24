// Small CSV reader and writer. Reads both , and ; because Excel saves either, depending on the language.
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const head = text.split(/\r?\n/, 1)[0], sep = head.split(';').length > head.split(',').length ? ';' : ',';
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  const [h, ...body] = rows.filter(r => r.some(x => x.trim()));
  return body.map(r => Object.fromEntries(h.map((k, i) => [k.trim(), r[i] ?? ''])));
}

export function toCsv(fields, rows, sep = ',') {
  const q = v => { v = String(v ?? ''); return /[",;\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return '\uFEFF' + [fields, ...rows.map(r => fields.map(f => r[f]))].map(r => r.map(q).join(sep)).join('\r\n') + '\r\n';
}
