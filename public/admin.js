(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  function api(method, path, body) {
    return fetch('/api/' + path, { method: method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function t(iso) { return iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '–'; }
  function dur(ms) {
    if (ms === null || ms === undefined) return '–';
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    return (h ? h + 'h ' : '') + m + 'm ' + ((ms % 60000) / 1000).toFixed(1) + 's';
  }
  function img(id) { return '<img src="/media/' + id + '.jpg" alt="" loading="lazy" />'; }

  function load() {
    api('GET', 'admin').then(function (r) {
      if (r._status !== 200) { $('#login').hidden = false; $('#view').hidden = true; return; }
      $('#login').hidden = true; $('#view').hidden = false;
      $('#testFlag').hidden = !r.test;
      $('#phase').textContent = { before: 'Not open yet', open: 'Voting is OPEN', closed: 'Voting closed' }[r.phase];
      $('#summary').textContent = r.players + ' drawings · ' + r.guessers + ' players can guess · ' + r.opened + ' opened the board' + (r.decoys.length ? ' · decoys: ' + r.decoys.join(', ') : '') + (r.phase !== 'closed' ? ' · rankings are live, not final' : '');

      $('#progress tbody').innerHTML = r.progress.map(function (p) {
        return '<tr><td>' + esc(p.name) + '</td><td>' + t(p.opened) + '</td><td>' + t(p.lastChange) + '</td><td>' + t(p.done) + '</td><td>' + p.linked + ' / ' + p.toLink + '</td></tr>';
      }).join('');

      $('#eye tbody').innerHTML = r.eye.map(function (x) {
        var cls = x.canWin === false ? 'out' : x.rank === 1 && x.right > 0 ? 'win' : '';
        return '<tr class="' + cls + '"><td>' + (x.rank || '–') + '</td><td>' + esc(x.name) + (x.canWin === false ? ' (can\'t win)' : '') + '</td><td>' + x.right + '</td><td>' + x.linked + '</td><td>' + dur(x.time) + '</td></tr>';
      }).join('');

      $('#tieNote').hidden = !r.winners.portraitPlayoff;
      $('#tieNote').textContent = 'Tie at the top: ' + r.winners.portrait.join(', ') + '.';
      $('#portraits').innerHTML = r.portraits.map(function (x) {
        var bonus = [x.extra ? 'bonus +' + x.extra : '', x.self ? 'played +1' : ''].filter(Boolean).join(', ') || 'no bonus';
        return '<div class="rv' + (x.rank === 1 ? ' win' : '') + '">' + (x.rank ? '<span class="rank">#' + x.rank + '</span>' : '') +
          '<div class="pair">' + img(x.drawing) + img(x.face) + '</div>' +
          '<div class="meta"><b>' + esc(x.name) + '</b>Score ' + x.score + ' · recognised ' + x.recognised + '×<br>' + bonus + (x.canWin === false ? '<br>can\'t win' : '') + '</div></div>';
      }).join('');
    });
  }

  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    api('POST', 'login', { code: $('#code').value }).then(function (r) {
      if (r._status !== 200 || !r.admin) { $('#err').textContent = r.error || 'Not an organiser code.'; return; }
      load();
    });
  });
  $('#refresh').addEventListener('click', load);
  load();
})();
