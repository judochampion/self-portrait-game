// Made-up answers for "npm run demo:results", in the same shape as the real ones.
export function demoAnswers(game) {
  const [a, b, c, d] = game.players, [g1, g2] = game.guessersOnly, [x, y] = game.decoys;
  const day = Date.now() - 6 * 3600e3, at = min => new Date(day + min * 60e3).toISOString();
  const links = pairs => Object.fromEntries(pairs.map(([p, face]) => [p.drawing, face.face]));
  const play = (start, minutes, l) => ({ firstSeenAt: at(start), lastChangeAt: at(start + minutes - 1), doneAt: at(start + minutes), links: l });
  return {
    ['p/' + a.id]: play(3, 6, links([[b, b], [c, d], [d, c]])),
    ['p/' + b.id]: play(10, 9, links([[a, a], [c, c], [d, d]])),
    ['p/' + c.id]: play(22, 14, links([[a, a], [b, x], [d, d]])),
    ['p/' + d.id]: play(31, 5, links([[a, a], [b, b], [c, y]])),
    ['p/' + g1.id]: play(45, 11, links([[a, a], [b, x], [c, d], [d, y]])),
    ['p/' + g2.id]: play(60, 8, links([[a, a], [b, b], [c, d], [d, c]])),
  };
}
