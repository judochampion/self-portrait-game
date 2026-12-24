// Counting for both prizes. Pure function: game data + saved state in, results out.
//
// Sharpest eye: most right links. A drawer's own drawing is linked for them and counts as one
//   right link once they played, so drawers and guess-only players both count out of all drawings. Tie: shortest time from
//   first look at the board to "I'm done" (finishAt). No change saved = slowest.
//   Thinking before pressing I'm done counts, and so does reopening afterwards. Never pressed
//   it after the last change or reopen? Then that moment is the finish.
// Best self-portrait: times recognised by other players + bonus points from players.csv
//   + 1 for playing (you recognise yourself, so not playing never pays).

// Finish = the latest of: last change, last "I'm done", last reopen after I'm done.
// Reopening (even just to look) restarts the clock until the next I'm done.
function finishAt(s) {
  const t = [s.lastChangeAt, s.doneAt, s.reopenAt].filter(Boolean).map(Date.parse);
  return t.length ? new Date(Math.max.apply(null, t)).toISOString() : null;
}
// After I'm done the board stays closed until the player reopens it (which costs time).
function closedAfterDone(s) {
  return !!s.doneAt && !(s.reopenAt && Date.parse(s.reopenAt) > Date.parse(s.doneAt));
}

function score(game, state) {
  const byId = new Map(game.players.map(p => [p.id, p]));
  const ownerOfDrawing = new Map(game.players.map(p => [p.drawing, p.id]));
  const ownerOfFace = new Map(game.players.map(p => [p.face, p.id]));
  const recognisedBy = new Map(game.players.map(p => [p.id, []]));

  const guessers = game.players.concat(game.guessersOnly || []).filter(p => p.guesses).map(p => {
    const s = (state.players && state.players[p.id]) || {};
    const links = s.links || {};
    let right = 0, linked = 0;
    for (const [d, f] of Object.entries(links)) {
      const author = ownerOfDrawing.get(d);
      if (!author || author === p.id) continue;
      linked++;
      if (ownerOfFace.get(f) === author) { right++; recognisedBy.get(author).push(p.id); }
    }
    const played = !!(s.firstSeenAt && s.lastChangeAt);
    if (played && byId.has(p.id)) { right++; linked++; }   // own drawing, already linked: recognising yourself is a point
    const end = finishAt(s);
    const time = s.firstSeenAt && s.lastChangeAt && end ? Date.parse(end) - Date.parse(s.firstSeenAt) : null;
    return { id: p.id, name: p.name, canWin: p.canWin, right, linked, time, firstSeenAt: s.firstSeenAt || null, lastChangeAt: s.lastChangeAt || null };
  });

  const t = x => (x.time === null ? Infinity : x.time);
  const eye = guessers.slice().sort((a, b) => b.right - a.right || t(a) - t(b) || a.name.localeCompare(b.name));
  rank(eye, (a, b) => a.right === b.right && t(a) === t(b));

  const portraits = game.players.map(p => {
    const rec = recognisedBy.get(p.id).length;
    const s = (state.players && state.players[p.id]) || {};
    const self = s.firstSeenAt && s.lastChangeAt ? 1 : 0;   // played (saved at least one link): +1 for your own drawing
    const extra = p.bonus || 0, bonus = extra + self;
    return { id: p.id, name: p.name, canWin: p.canWin, drawing: p.drawing, face: p.face, recognised: rec, extra, self: !!self, bonus, score: rec + bonus };
  }).sort((a, b) => b.score - a.score || b.recognised - a.recognised || a.name.localeCompare(b.name));
  rank(portraits.filter(x => x.canWin), (a, b) => a.score === b.score);

  const eyeWinners = eye.filter(x => x.canWin && x.rank === 1 && x.right > 0);
  const top = portraits.filter(x => x.canWin && x.rank === 1);
  return {
    players: game.players.length,
    guessers: guessers.length,
    opened: guessers.filter(x => x.firstSeenAt).length,
    eye,
    portraits,
    winners: {
      eye: eyeWinners.map(x => x.name),
      portrait: top.map(x => x.name),
      portraitPlayoff: top.length > 1,
    },
  };
}

// competition ranking (1, 1, 3) among the rows that can win; the rest get no rank
function rank(rows, same) {
  let r = 0, prev = null, i = 0;
  for (const x of rows) {
    if (x.canWin === false) { x.rank = null; continue; }
    i++;
    if (!prev || !same(prev, x)) r = i;
    x.rank = r; prev = x;
  }
}

// After closing time: every drawing with its author, how often it was recognised, the decoys,
// and (for one player) each of their links, right or wrong. Pure function, like score().
function reveal(game, state, pid) {
  const only = game.guessersOnly || [], decoys = game.decoys || [];
  const nameOfFace = new Map(game.players.concat(only, decoys).map(p => [p.face, p.name]));
  const r = score(game, state);
  const rec = new Map(r.portraits.map(x => [x.id, x.recognised]));
  const drawings = game.players.map(p => ({ name: p.name, drawing: p.drawing, face: p.face, recognised: rec.get(p.id) || 0 }))
    .sort((a, b) => b.recognised - a.recognised || a.name.localeCompare(b.name));
  const out = { drawings, decoys: decoys.map(d => ({ name: d.name, face: d.face })) };
  // Mix-ups: whose drawing was taken for whom, counted over all players (never who made the mistake).
  const owner = new Map(game.players.map(p => [p.drawing, p])), mix = new Map();
  let links = 0, right = 0, played = 0;
  for (const g of game.players.concat(only)) {
    const s = (state.players && state.players[g.id]) || {};
    if (s.firstSeenAt && s.lastChangeAt) played++;
    for (const [d, f] of Object.entries(s.links || {})) {
      const a = owner.get(d);
      if (!a || a.id === g.id) continue;
      links++;
      if (f === a.face) { right++; continue; }
      const k = a.id + '|' + f, x = mix.get(k) || { from: a.name, fromFace: a.face, fromDrawing: a.drawing, to: nameOfFace.get(f) || '?', toFace: f, n: 0 };
      x.n++; mix.set(k, x);
    }
  }
  out.mixups = [...mix.values()].sort((a, b) => b.n - a.n || a.from.localeCompare(b.from));
  const decoyFaces = new Set(decoys.map(d => d.face)), lure = new Map();
  for (const x of out.mixups) if (decoyFaces.has(x.toFace)) lure.set(x.to, (lure.get(x.to) || 0) + x.n);
  out.stats = { played, links, right, decoyPicks: [...lure].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n) };
  if (pid) {
    const s = (state.players && state.players[pid]) || {}, links = s.links || {};
    const played = !!(s.firstSeenAt && s.lastChangeAt);   // own drawing counts as right once you played (see score)
    out.mine = game.players.filter(p => p.id !== pid || played).map(p => {
      if (p.id === pid) return { drawing: p.drawing, right: p.name, rightFace: p.face, chosen: p.name, chosenFace: p.face, ok: true, own: true };
      const f = links[p.drawing] || null;
      return { drawing: p.drawing, right: p.name, rightFace: p.face, chosen: f ? nameOfFace.get(f) || null : null, chosenFace: f, ok: f === p.face };
    }).sort((a, b) => (a.ok === b.ok ? a.right.localeCompare(b.right) : a.ok ? -1 : 1));
  }
  return out;
}

export { score, finishAt, closedAfterDone, reveal };
