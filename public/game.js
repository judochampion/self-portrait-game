/* The game: link each drawing to a colleague. The server knows the answers, this page never does. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var I = window.I18N || { set: function () {}, t: function (s, v) { return s.replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] !== undefined ? v[k] : m; }); }, locale: function () { return 'en-GB'; } };
  var t = I.t;
  var screens = ['login', 'before', 'intro', 'board', 'done', 'closed'];
  var me = null, drawings = [], faces = [], faceById = {}, links = {}, ownD = null, ownF = null, sel = null;
  var saveTimer = null, saving = false, dirty = false;

  function show(id) { screens.forEach(function (s) { $('#' + s).hidden = s !== id; }); document.body.classList.toggle('on-board', id === 'board'); }
  function when(iso) {
    return new Date(iso).toLocaleString(I.locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  }
  function hhmm(iso) { return new Date(iso).toLocaleTimeString(I.locale(), { hour: '2-digit', minute: '2-digit' }); }
  var MEDIA = '/media/';
  function api(method, path, body) {
    return fetch('/api/' + path, {
      method: method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); });
  }

  // texts from config.json: every <... data-cfg="title|charity|total|faces">
  function fillConfig(m) {
    var v = { title: m.site.title, charity: m.site.charity, total: m.total, faces: m.faces };
    [].forEach.call(document.querySelectorAll('[data-cfg]'), function (el) { el.textContent = v[el.getAttribute('data-cfg')]; });
    [].forEach.call(document.querySelectorAll('.extra-faces'), function (el) { el.hidden = m.faces <= m.total; });
  }
  // closing time: just the hour when the game lasts one day, otherwise with the date
  function closing(m) { return new Date(m.opensAt).toDateString() === new Date(m.closesAt).toDateString() ? hhmm(m.closesAt) : when(m.closesAt); }

  function route(m) {
    me = m;
    I.set(m.lang || m.site.language);
    document.title = m.site.title;
    fillConfig(m);
    $('#testFlag').hidden = !m.test; $('#testFlag2').hidden = !m.test;
    $('#who').textContent = m.loggedIn ? m.name : '';
    [].forEach.call(document.querySelectorAll('.closesAt'), function (el) { el.textContent = closing(m); });
    if (m.admin) { location.href = '/admin'; return; }
    if (m.phase === 'closed' && (m.loggedIn || !m.site.resultsNeedCode)) { show('closed'); showResults(); $('#resLogin').hidden = m.loggedIn; if (m.loggedIn) finalResult(); return; }
    if (!m.loggedIn) { show('login'); $('#code').focus(); return; }
    if (m.phase === 'before') { $('#opensAt').textContent = when(m.opensAt); show('before'); return; }
    if (m.started) { start(); return; }
    $('#firstName').textContent = m.name.split(' ')[0];
    show('intro');
  }

  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    $('#loginErr').textContent = '';
    api('POST', 'login', { code: $('#code').value }).then(function (r) {
      if (r._status !== 200) { $('#loginErr').textContent = t(r.error || 'Something went wrong.'); return; }
      route(r);
    }).catch(function () { $('#loginErr').textContent = t('No connection. Try again.'); });
  });

  $('#startBtn').addEventListener('click', start);

  function start() {
    api('POST', 'board').then(function (b) {
      if (b._status === 403) { return api('GET', 'me').then(route); }
      if (b._status !== 200) { show('login'); return; }
      T.first = b.firstSeenAt; T.last = b.lastChangeAt; T.done = b.doneAt; T.reopen = b.reopenAt || null;
      if (b.needConfirm) {                    // already pressed I'm done: the board stays closed until you reopen it
        showDone(b.linked, b.total, b.time); gate(); return;
      }
      drawings = b.drawings; faces = b.faces; links = b.links || {}; tick();
      faceById = {}; faces.forEach(function (f) { faceById[f.id] = f; if (f.own) ownF = f.id; });
      drawings.forEach(function (d) { if (d.own) ownD = d.id; });
      build(); show('board'); fit(); paint();
      setSaved(b.lastChangeAt ? t('Saved {t}', { t: hhmm(b.lastChangeAt) }) : '', '');
    });
  }

  function img(id, alt) { return '<img src="' + MEDIA + id + '.jpg" alt="' + (alt || '') + '" decoding="async" />'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var ZOOM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6"/></svg>';

  // One cell = the tile (click to pick), a zoom button, and for drawings a chip below the picture
  // that shows the link and has its own ✕. Separate buttons: a button can't hold another button.
  function cell(parent, tile, kind, i, label, own) {
    var c = document.createElement('div'); c.className = 'cell ' + kind; c.setAttribute('role', 'listitem');
    var z = document.createElement('button'); z.type = 'button'; z.className = 'zoom-btn'; z.setAttribute('aria-label', 'Enlarge ' + label); z.title = 'Enlarge';
    z.innerHTML = ZOOM_SVG;
    z.addEventListener('click', function () { openZoom(kind, i); });
    c.appendChild(tile); c.appendChild(z);
    if (kind === 'd') {
      var chip = document.createElement('div'); chip.className = 'chip';
      if (own) chip.innerHTML = '<span class="chip-text">' + t('Yours') + '</span>';
      c.appendChild(chip);
    }
    parent.appendChild(c);
    return c;
  }

  // name filter: ignores case and accents ("jose" finds José), matches the start of any name part
  function fold(t) { return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function applyFilter() {
    var q = fold($('#faceFilter').value.trim()), shown = 0;
    [].forEach.call(document.querySelectorAll('#faces .cell'), function (c) {
      var ok = !q || c.dataset.key.indexOf(q) === 0 || c.dataset.key.indexOf(' ' + q) >= 0 || (q.length > 2 && c.dataset.key.indexOf(q) >= 0);
      c.hidden = !ok; if (ok) shown++;
    });
    $('#faceFilterX').hidden = !q;
    $('#noMatch').hidden = shown > 0;
    $('#noMatch').textContent = shown ? '' : t('No colleague matches "{q}".', { q: $('#faceFilter').value.trim() });
  }
  $('#faceFilter').addEventListener('input', applyFilter);
  $('#faceFilter').addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && this.value) { e.stopPropagation(); this.value = ''; applyFilter(); }
    if (e.key === 'Enter') {                       // Enter on a single match: pick it
      var vis = [].filter.call(document.querySelectorAll('#faces .cell'), function (c) { return !c.hidden; });
      if (vis.length === 1) { var t = vis[0].querySelector('.tile'); if (!t.disabled) t.click(); this.value = ''; applyFilter(); }
    }
  });
  $('#faceFilterX').addEventListener('click', function () { $('#faceFilter').value = ''; applyFilter(); $('#faceFilter').focus(); });

  function build() {
    var elD = $('#drawings'), elF = $('#faces');
    elD.innerHTML = ''; elF.innerHTML = '';
    drawings.forEach(function (d, i) {
      d.no = i + 1;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'tile drawing' + (d.own ? ' own' : ''); b.dataset.id = d.id;
      b.innerHTML = img(d.id) + '<span class="no">' + (d.own ? t('Yours') : d.no) + '</span>';
      if (d.own) b.disabled = true; else b.addEventListener('click', function () { tap('d', d.id); });
      cell(elD, b, 'd', i, d.own ? 'your drawing' : 'drawing ' + d.no, d.own);
    });
    faces.forEach(function (f, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'tile face' + (f.own ? ' own' : ''); b.dataset.id = f.id;
      b.innerHTML = img(f.id, '') + '<span class="name"><span>' + (f.own ? t('You') : esc(f.name)) + '</span></span><span class="link"></span>';
      if (f.own) b.disabled = true; else b.addEventListener('click', function () { tap('f', f.id); });
      cell(elF, b, 'f', i, 'photo of ' + f.name).dataset.key = fold(f.name);
    });
    $('#faceCount').textContent = faces.length;
    applyFilter();
  }

  // Size the tiles so both columns fit on the screen without scrolling (laptops), within limits.
  function fitGrid(grid, n, extra, min, max) {
    var col = grid.parentNode, W = grid.clientWidth, gap = 10;
    var H = window.innerHeight - colTop - 8 - (grid.getBoundingClientRect().top - col.getBoundingClientRect().top + col.scrollTop) - 16;
    var best = min;
    for (var s = max; s >= min; s -= 2) {
      var cols = Math.max(1, Math.floor((W + gap) / (s + gap)));
      if (Math.ceil(n / cols) * (s + extra + gap) - gap <= H) { best = s; break; }
    }
    grid.style.setProperty('--tile', best + 'px');
  }
  var colTop = 130;
  function fit() {
    if (!drawings.length || $('#board').hidden || window.innerWidth <= 760) return;
    colTop = Math.round($('.columns').getBoundingClientRect().top + window.scrollY + 12);
    document.documentElement.style.setProperty('--colTop', colTop + 'px');
    fitGrid($('#drawings'), drawings.length, 38, 100, 230);   // 38 = chip under the drawing + borders
    fitGrid($('#faces'), faces.length, 42, 70, 170);          // 42 = name (two lines) + borders
  }
  var fitTimer; window.addEventListener('resize', function () { clearTimeout(fitTimer); fitTimer = setTimeout(fit, 120); });

  function drawingOf(faceId) { for (var d in links) if (links[d] === faceId) return d; return null; }
  function noOf(dId) { for (var i = 0; i < drawings.length; i++) if (drawings[i].id === dId) return drawings[i].no; return '?'; }

  // Picking never removes a link by itself: a misclick costs nothing. Removing is the ✕ on the chip.
  function tap(kind, id) {
    if (me.phase !== 'open') return;
    if (!sel || sel.kind === kind) {
      sel = sel && sel.id === id ? null : { kind: kind, id: id };            // same one again: deselect
    } else {
      var d = kind === 'd' ? id : sel.id, f = kind === 'f' ? id : sel.id;
      var oldD = drawingOf(f), oldF = links[d];
      if (oldD === d) { sel = null; paint(); return; }                        // already linked like this
      if (oldD) delete links[oldD];
      links[d] = f; sel = null; changed();
      if ($('#faceFilter').value) { $('#faceFilter').value = ''; applyFilter(); }   // next pick sees everyone again
      if (oldD) note(t('{a} moved from drawing {x} to drawing {y}.', { a: faceById[f].name, x: noOf(oldD), y: noOf(d) }), d, oldD, f, oldF);
      else if (oldF) note(t('Drawing {x}: {a} replaced by {b}.', { x: noOf(d), a: faceById[oldF].name, b: faceById[f].name }), d, null, f, oldF);
      else note('');
      flash(d);
    }
    paint();
  }
  function unlink(dId) {
    if (me.phase !== 'open' || !links[dId]) return;
    var f = links[dId]; delete links[dId]; if (sel && sel.id === dId) sel = null;
    changed(); paint();
    note(t('Removed {a} from drawing {x}.', { a: faceById[f].name, x: noOf(dId) }), dId, null, null, f);
  }

  // short message with Undo, for anything that changed more than the click suggests
  var undoTo = null, noteTimer;
  function note(text, d, oldD, f, oldF) {
    clearTimeout(noteTimer);
    $('#note').hidden = !text; $('#noteText').textContent = text || '';
    $('#hint').hidden = !!text;   // the message takes the hint's place, so the bar keeps its height
    undoTo = text ? { d: d, oldD: oldD, f: f, oldF: oldF } : null;
    if (text) noteTimer = setTimeout(function () { note(''); }, 8000);
  }
  $('#noteUndo').addEventListener('click', function () {
    var u = undoTo; if (!u) return;
    if (u.f) delete links[u.d];
    if (u.oldF) links[u.d] = u.oldF;
    if (u.oldD && u.f) links[u.oldD] = u.f;
    note(''); changed(); paint();
  });
  function flash(dId) {
    var b = document.querySelector('#drawings .tile[data-id="' + dId + '"]');
    if (!b) return; b = b.parentNode; b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash');
  }

  function paint() {
    var total = drawings.length - (ownD ? 1 : 0), n = Object.keys(links).filter(function (d) { return d !== ownD; }).length;
    $('#progress').textContent = t('{n} of {t} linked', { n: n, t: total });
    $('#doneBtn').disabled = n === 0;
    $('#doneBtn').className = 'btn small ' + (n === total ? 'primary' : 'secondary');
    var h = $('#hint');
    h.classList.toggle('active', !!sel);
    if (sel && sel.kind === 'd') {
      var cur = links[sel.id];
      h.innerHTML = t('<b>Now click the colleague who drew number {x}.</b> ', { x: noOf(sel.id) }) +
        (cur ? t('Now linked to {a}. ', { a: esc(faceById[cur].name) }) : '') + t('Tip: 🔍 on a face shows them side by side.');
    } else if (sel) {
      var dd = drawingOf(sel.id);
      h.innerHTML = t('<b>Now click the drawing of {a}.</b> ', { a: esc(faceById[sel.id].name) }) +
        (dd ? t('Now linked to drawing {x}. ', { x: noOf(dd) }) : '') + t('Tip: 🔍 on a drawing shows them side by side.');
    } else {
      h.textContent = stopped() ? t("You're done: your time has stopped. Looking is free, but a change restarts the clock.")
        : n === total ? t("All linked! Happy with it? Press I'm done to stop your time.")
        : t('Click a drawing, then the colleague who drew it. Click it again or press Esc to cancel.');
    }
    document.body.classList.toggle('picking-f', !!sel && sel.kind === 'd');
    document.body.classList.toggle('picking-d', !!sel && sel.kind === 'f');

    [].forEach.call(document.querySelectorAll('#drawings .tile'), function (b) {
      var f = links[b.dataset.id], d = drawings.filter(function (x) { return x.id === b.dataset.id; })[0], c = b.parentNode;
      var isSel = !!sel && sel.kind === 'd' && sel.id === b.dataset.id;
      c.classList.toggle('sel', isSel);
      c.classList.toggle('linked', !!f && !d.own);
      b.setAttribute('aria-label', d.own ? 'Your own drawing' : 'Drawing ' + d.no + (f ? ', linked to ' + faceById[f].name : ', not linked yet'));
      if (d.own) return;
      b.setAttribute('aria-pressed', String(isSel));
      var chip = c.querySelector('.chip');
      if (f) {
        chip.innerHTML = img(f, '') + '<span class="chip-text" title="' + esc(faceById[f].name) + '">' + esc(faceById[f].name) + '</span>' +
          '<button type="button" class="chip-x" aria-label="Remove link to ' + esc(faceById[f].name) + '" title="Remove link">✕</button>';
        chip.querySelector('.chip-x').addEventListener('click', function () { unlink(d.id); });
        chip.querySelector('.chip-x').disabled = me.phase !== 'open';
      } else chip.innerHTML = '<span class="chip-text empty">' + (isSel ? t('Pick a face →') : t('not linked yet')) + '</span>';
    });
    [].forEach.call(document.querySelectorAll('#faces .tile'), function (b) {
      var d = drawingOf(b.dataset.id), f = faceById[b.dataset.id], c = b.parentNode;
      var isSel = !!sel && sel.kind === 'f' && sel.id === b.dataset.id;
      c.classList.toggle('sel', isSel);
      c.classList.toggle('linked', !!d && !f.own);
      b.querySelector('.link').textContent = d && !f.own ? '#' + noOf(d) : '';
      b.setAttribute('aria-label', f.name + (f.own ? ' (you)' : d ? ', linked to drawing ' + noOf(d) : ''));
      if (!f.own) b.setAttribute('aria-pressed', String(isSel));
    });
    if ($('#zoom').open) renderZoom();
  }

  // ---- enlarge: one picture, or the selected drawing/face next to it to compare ----
  var zk = null, zi = 0;
  function openZoom(kind, i) { zk = kind; zi = i; renderZoom(); if (!$('#zoom').open) $('#zoom').showModal(); $('#zoomClose').focus(); }
  function zList() { return zk === 'd' ? drawings : faces; }
  function zLabel(kind, item) {
    if (kind === 'd') return item.own ? t('Your drawing') : t('Drawing {x}', { x: item.no });
    return item.name + (item.own ? ' (you)' : '');
  }
  function zFig(kind, item, cls) {
    return '<figure class="zoom-fig ' + (kind === 'd' ? 'drawing ' : 'face ') + (cls || '') + '">' +
      '<img src="' + MEDIA + item.id + '.jpg" alt="' + esc(zLabel(kind, item)) + '" />' +
      '<figcaption>' + esc(zLabel(kind, item)) + '</figcaption></figure>';
  }
  function renderZoom() {
    var list = zList(), item = list[zi], other = null, otherKind = zk === 'd' ? 'f' : 'd';
    if (sel && sel.kind === otherKind && !item.own) other = otherKind === 'd' ? drawings.filter(function (x) { return x.id === sel.id; })[0] : faceById[sel.id];
    $('#zoomTitle').textContent = other ? 'Compare' : zLabel(zk, item);
    var a = other ? (otherKind === 'd' ? zFig('d', other, 'pinned') + zFig('f', item) : zFig('d', item) + zFig('f', other, 'pinned')) : zFig(zk, item);
    $('#zoomPics').innerHTML = a;
    $('#zoomPics').classList.toggle('two', !!other);
    var linkedTo = zk === 'd' ? links[item.id] : drawingOf(item.id);
    $('#zoomNote').textContent = item.own ? t('Already linked: this one is yours.')
      : linkedTo ? (zk === 'd' ? t('Linked to {a}.', { a: faceById[linkedTo].name }) : t('Linked to drawing {x}.', { x: noOf(linkedTo) }))
      : other ? (zk === 'd' ? t('← → to try the next drawing.') : t('← → to try the next colleague.')) : t('← → to browse. Esc to close.');
    var act = $('#zoomAct'), open = me && me.phase === 'open';
    act.hidden = !open || item.own;
    if (other) act.textContent = t('Link drawing {x} to {a}', { x: (otherKind === 'd' ? other.no : item.no), a: (otherKind === 'f' ? other.name : item.name) });
    else if (sel && sel.kind === zk && sel.id === item.id) act.textContent = 'Deselect';
    else act.textContent = zk === 'd' ? t('Select this drawing') : t('Select {a}', { a: item.name });
  }
  function zStep(n) { var list = zList(); zi = (zi + n + list.length) % list.length; renderZoom(); }
  $('#zoomPrev').addEventListener('click', function () { zStep(-1); });
  $('#zoomNext').addEventListener('click', function () { zStep(1); });
  $('#zoomClose').addEventListener('click', function () { $('#zoom').close(); });
  $('#zoom').addEventListener('click', function (e) { if (e.target === this) this.close(); });   // click on the backdrop
  $('#zoom').addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); zStep(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); zStep(1); }
  });
  $('#zoomAct').addEventListener('click', function () {
    var item = zList()[zi], linking = sel && sel.kind !== zk;
    tap(zk, item.id);
    if (linking) $('#zoom').close();
  });

  // ---- your time: Start -> I'm done. Opening the board again after I'm done (even to look) restarts it ----
  var T = { first: null, last: null, done: null, reopen: null };
  function ms(iso) { return iso ? Date.parse(iso) : null; }
  function stopped() { return !!T.done && !(T.reopen && ms(T.reopen) > ms(T.done)); }
  function clock(t) {
    var s = Math.max(0, Math.floor(t / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }
  function finalTime() {                       // Start until the latest of: last change, I'm done, reopen
    if (!T.last) return null;
    return Math.max(ms(T.last), ms(T.done) || 0, ms(T.reopen) || 0) - ms(T.first);
  }
  function tick() {
    var el = $('#clock'); if (!el || !T.first) return;
    var st = stopped();
    el.classList.toggle('stopped', st);
    $('#clockIcon').textContent = st ? '⏸' : '⏱';
    $('#clockTime').textContent = st ? (finalTime() === null ? '–' : clock(finalTime())) : clock(Date.now() - ms(T.first));
    $('#clockLabel').textContent = st ? t('your time · stopped') : t('your time · running');
    el.title = st ? t("Stopped when you pressed I'm done. Opening the board again restarts it.")
                  : t("Runs from Start until you press I'm done. Thinking counts too.");
  }
  setInterval(tick, 1000);

  function showDone(linked, total, time) {
    $('#doneLinked').textContent = t('{n} of {t}', { n: linked, t: total });
    $('#doneTime').textContent = time === null || time === undefined ? t('no links yet') : clock(time);
    show('done'); window.scrollTo(0, 0);
  }

  // coming back after "I'm done" (button or a new visit): the board only opens after a yes, and that costs time
  function gate() {
    $('#gateFrom').textContent = finalTime() === null ? '–' : clock(finalTime());
    $('#gateTo').textContent = clock(Date.now() - ms(T.first));
    $('#gate').showModal(); $('#gateStay').focus();
  }
  $('#gateGo').addEventListener('click', function () {
    $('#gate').close();
    api('POST', 'reopen').then(function (r) {
      if (r._status === 403) { return api('GET', 'me').then(route); }
      start();
    });
  });
  $('#gateStay').addEventListener('click', function () { $('#gate').close(); show('done'); });

  // after closing time: your final score
  function finalResult() {
    api('GET', 'result').then(function (r) {
      if (r._status !== 200) return;
      $('#closedRight').textContent = t('{n} of {t}', { n: r.right, t: r.total });
      $('#closedTime').textContent = r.time === null || r.time === undefined ? t('no links') : clock(r.time);
      $('#closedResult').hidden = false;
      if (r.links && r.links.length) {   // each of your links, right or wrong
        $('#myLinksH').textContent = t('Your links: {n} of {t} right', { n: r.right, t: r.total });
        var g = $('#myLinksGrid'); g.textContent = '';
        r.links.forEach(function (x) {
          var c = rvCard(g, x.ok ? 'ok' : 'no', [x.drawing, x.rightFace]);
          rvText(c, 'b', (x.ok ? '✓ ' : '✗ ') + x.right).className = 'mark';
          if (!x.ok) rvText(c, 'small', x.chosen ? t('You chose {a}', { a: x.chosen }) : t('Not linked'));
        });
        $('#myLinks').hidden = false; if ($('#resNav') && $('#resNav').children.length) buildNav();
      }
    });
  }
  // a results card: pictures side by side, text below (textContent only: names never become HTML)
  function rvCard(parent, cls, ids) {
    var c = document.createElement('div'); c.className = 'rv ' + (cls || '');
    if (ids && me && me.loggedIn) {
      var p = document.createElement('div'); p.className = 'rv-pics' + (ids.length === 1 ? ' one' : '');
      ids.forEach(function (id) { var im = document.createElement('img'); im.src = MEDIA + id + '.jpg'; im.alt = ''; im.loading = 'lazy'; p.appendChild(im); });
      c.appendChild(p);
    }
    parent.appendChild(c); return c;
  }
  function rvText(c, tag, text) { var e = document.createElement(tag); e.textContent = text; c.appendChild(e); return e; }
  // after closing time: winners and both rankings
  function resCell(tr, text) { var td = document.createElement('td'); td.textContent = text; tr.appendChild(td); }
  function names(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + t(' and ') + list[list.length - 1]; }
  function showResults() {
    api('GET', 'results').then(function (r) {
      if (r._status !== 200) { $('#resLoading').textContent = t('The results are being counted. Reload in a minute.'); return; }
      var eyeTop = r.eye.filter(function (x) { return x.rank === 1 && x.right > 0; });
      if (eyeTop.length) {
        $('#resEye').textContent = names(eyeTop.map(function (x) { return x.name; }));
        $('#resEyeSub').textContent = t('{n} right', { n: eyeTop[0].right }) + (eyeTop[0].time !== null ? ' · ' + clock(eyeTop[0].time) : '');
      } else { $('#resEye').textContent = t('No winner'); }
      var top = r.portraits.filter(function (x) { return x.rank === 1; });
      if (top.length > 1) {
        $('#resPortrait').textContent = t('Tie: {names}', { names: names(top.map(function (x) { return x.name; })) });
        $('#resPortraitSub').textContent = t('Tied on {p} points. The organiser decides how to break the tie.', { p: top[0].score });
      } else if (top.length === 1) {
        $('#resPortrait').textContent = top[0].name;
        $('#resPortraitSub').textContent = t('{s} points (recognised {r} times + {b} bonus)', { s: top[0].score, r: top[0].recognised, b: top[0].bonus });
      }
      var eb = $('#resEyeRows'); eb.textContent = '';
      r.eye.forEach(function (x) { var tr = document.createElement('tr'); if (x.rank === 1 && x.right > 0) tr.className = 'top'; resCell(tr, x.rank || ''); resCell(tr, x.name); resCell(tr, x.right); resCell(tr, x.time === null ? '–' : clock(x.time)); eb.appendChild(tr); });
      var pb = $('#resPortraitRows'); pb.textContent = '';
      r.portraits.forEach(function (x) { var tr = document.createElement('tr'); if (x.rank === 1) tr.className = 'top'; resCell(tr, x.rank || ''); resCell(tr, x.name); resCell(tr, x.recognised); resCell(tr, '+' + x.bonus); resCell(tr, x.score); pb.appendChild(tr); });
      if (r.reveal && r.reveal.length) {   // every drawing with its author, most recognised first
        $('#revealH').textContent = t('Who drew who? All {n} drawings', { n: r.reveal.length });
        $('#revealNote').textContent = t('Log in with your code to see the drawings next to the photos.'); $('#revealNote').hidden = !!(me && me.loggedIn);
        var rg = $('#revealGrid'); rg.textContent = '';
        r.reveal.forEach(function (x) {
          var c = rvCard(rg, '', [x.drawing, x.face]);
          rvText(c, 'b', x.name);
          rvText(c, 'small', t('recognised {n} of {g} times', { n: x.recognised, g: (r.stats ? r.stats.played : r.guessers) - 1 }));
        });
        $('#reveal').hidden = false;
      }
      if (r.decoys && r.decoys.length) {   // on the board, but no drawing
        $('#decoysH').textContent = t('The decoys: on the board, but no drawing ({n})', { n: r.decoys.length });
        var dg = $('#decoysGrid'); dg.textContent = '';
        r.decoys.forEach(function (x) { rvText(rvCard(dg, '', [x.face]), 'b', x.name); });
        $('#decoys').hidden = false;
      }
      $('#results').hidden = false; $('#resLoading').hidden = true;
      try { winnerPics(r, eyeTop, top); showFacts(r); showMixups(r); buildNav(); } catch (e) { if (window.console) console.error(e); }
      if (!sessionStorage.getItem('confetti')) { sessionStorage.setItem('confetti', '1'); setTimeout(confetti, 400); }
    }).catch(function () { $('#resLoading').textContent = t('Could not load the results. Reload the page.'); });
  }

  // ---- after closing time: fun facts, the mix-up graph and a little confetti ----
  var CALM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function countUp(el, to, suffix) {
    if (CALM) { el.textContent = to + (suffix || ''); return; }
    var t0 = null;
    (function step(ts) { if (!t0) t0 = ts; var k = Math.min(1, (ts - t0) / 1400), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(to * e) + (suffix || ''); if (k < 1) requestAnimationFrame(step); })(performance.now());
  }
  function whenSeen(el, fn) {
    if (!('IntersectionObserver' in window)) return fn();
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold: .25 }); io.observe(el);
  }
  function showFacts(r) {
    var st = r.stats; if (!st || !st.links) return;
    var g = $('#factsGrid'); g.textContent = '';
    function fact(num, suffix, label, sub) {
      var c = document.createElement('div'); c.className = 'fact';
      var n = document.createElement('b'); n.className = 'fact-n'; n.textContent = '0'; c.appendChild(n);
      rvText(c, 'span', label); if (sub) rvText(c, 'small', sub); g.appendChild(c); return function () { countUp(n, num, suffix); };
    }
    var go = [];
    go.push(fact(st.played, '', t('players played')));
    go.push(fact(st.links, '', t('links made')));
    go.push(fact(Math.round(100 * st.right / st.links), '%', t('of all links were right')));
    var rv = r.reveal || [];
    if (rv.length) {
      go.push(fact(rv[0].recognised, '×', t('Easiest drawing'), rv[0].name));
      var low = rv[rv.length - 1]; go.push(fact(low.recognised, '×', t('Toughest drawing'), low.name));
    }
    if (st.decoyPicks && st.decoyPicks.length) go.push(fact(st.decoyPicks[0].n, '×', t('Best decoy'), st.decoyPicks[0].name));
    if (r.mixups && r.mixups.length) go.push(fact(r.mixups[0].n, '×', t('Biggest mix-up'), t('{a} taken for {b}', { a: r.mixups[0].from, b: r.mixups[0].to })));
    $('#factsH').textContent = t('The day in numbers');
    $('#facts').hidden = false;
    whenSeen(g, function () { g.classList.add('go'); go.forEach(function (f) { f(); }); });
  }
  var SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, parent) { var e = document.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function initials(n) { return n.split(/\s+/).map(function (w) { return w.charAt(0); }).slice(0, 2).join('').toUpperCase(); }
  function showMixups(r) {
    var mx = r.mixups || []; if (!mx.length) return;
    var decoy = {}; (r.decoys || []).forEach(function (d) { decoy[d.face] = true; });
    var nodes = [], byFace = {};
    function node(face, name) { if (!byFace[face]) { byFace[face] = { face: face, name: name, out: 0, inn: 0, decoy: !!decoy[face] }; nodes.push(byFace[face]); } return byFace[face]; }
    mx.forEach(function (m) { node(m.fromFace, m.from).out += m.n; node(m.toFace, m.to).inn += m.n; });
    // around the circle: people with drawings first, then the decoys; each group by name
    nodes.sort(function (a, b) { return (a.decoy - b.decoy) || a.name.localeCompare(b.name); });
    var small = (document.documentElement.clientWidth || 800) < 600, W = 820, C = W / 2, R = small ? 255 : 300, NR = small ? 33 : 21, svg = $('#mixSvg'); svg.classList.toggle('small', small); svg.textContent = '';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + W);
    var defs = sv('defs', {}, svg);
    [['mixA', 'var(--accent-600)'], ['mixD', 'var(--coral, #FF6B5B)']].forEach(function (m) {
      var mk = sv('marker', { id: m[0], viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, defs);
      sv('path', { d: 'M0,0 L10,5 L0,10 z', fill: m[1] }, mk);
    });
    nodes.forEach(function (n, i) {
      var a = -Math.PI / 2 + 2 * Math.PI * i / nodes.length; n.a = a; n.x = C + R * Math.cos(a); n.y = C + R * Math.sin(a);
      var cp = sv('clipPath', { id: 'mc' + i }, defs); sv('circle', { cx: n.x, cy: n.y, r: NR }, cp); n.clip = 'mc' + i;
    });
    var gE = sv('g', { 'class': 'mix-edges' }, svg), gN = sv('g', { 'class': 'mix-nodes' }, svg), edges = [];
    var max = mx[0].n;
    mx.forEach(function (m, i) {
      var A = byFace[m.fromFace], B = byFace[m.toFace];
      var mxp = (A.x + B.x) / 2, myp = (A.y + B.y) / 2, dx = B.x - A.x, dy = B.y - A.y, L = Math.sqrt(dx * dx + dy * dy) || 1;
      var cx = mxp + (C - mxp) * .45 + (-dy / L) * 22, cy = myp + (C - myp) * .45 + (dx / L) * 22;   // bow inwards, a little to one side
      function trim(P, Q, d) { var ux = Q.x - P.x, uy = Q.y - P.y, l = Math.sqrt(ux * ux + uy * uy) || 1; return { x: P.x + ux / l * d, y: P.y + uy / l * d }; }
      var s = trim(A, { x: cx, y: cy }, NR + 3), e = trim(B, { x: cx, y: cy }, NR + 6);
      var p = sv('path', { d: 'M' + s.x + ',' + s.y + ' Q' + cx + ',' + cy + ' ' + e.x + ',' + e.y,
        'class': 'mix-edge' + (B.decoy ? ' to-decoy' : ''), 'stroke-width': (1.6 + 6 * m.n / max).toFixed(1),
        'marker-end': 'url(#' + (B.decoy ? 'mixD' : 'mixA') + ')' }, gE);
      sv('title', {}, p).textContent = t('{a}\u2019s drawing taken for {b}: {n}×', { a: m.from, b: m.to, n: m.n });
      p.dataset.a = m.fromFace; p.dataset.b = m.toFace; p.style.transitionDelay = (CALM ? 0 : 300 + i * 70) + 'ms';
      edges.push(p);
    });
    var loggedIn = me && me.loggedIn;
    nodes.forEach(function (n, i) {
      var g = sv('g', { 'class': 'mix-node' + (n.decoy ? ' decoy' : ''), tabindex: 0, role: 'button' }, gN);
      g.style.transformOrigin = n.x + 'px ' + n.y + 'px'; g.style.animationDelay = (CALM ? 0 : i * 35) + 'ms';
      sv('circle', { cx: n.x, cy: n.y, r: NR + 3, 'class': 'ring' }, g);
      if (loggedIn) sv('image', { href: MEDIA + n.face + '.jpg', x: n.x - NR, y: n.y - NR, width: 2 * NR, height: 2 * NR, 'clip-path': 'url(#' + n.clip + ')', preserveAspectRatio: 'xMidYMid slice' }, g);
      else { sv('circle', { cx: n.x, cy: n.y, r: NR, 'class': 'ini-bg' }, g); var it = sv('text', { x: n.x, y: n.y + 5, 'text-anchor': 'middle', 'class': 'ini' }, g); it.textContent = initials(n.name); }
      var lx = C + (R + NR + 12) * Math.cos(n.a), ly = C + (R + NR + 12) * Math.sin(n.a) + 4, c = Math.cos(n.a);
      var lab = sv('text', { x: lx, y: ly, 'text-anchor': Math.abs(c) < .2 ? 'middle' : c > 0 ? 'start' : 'end', 'class': 'lab' }, g);
      lab.textContent = n.name.split(' ')[0] + (n.decoy ? ' \uD83E\uDD86' : '');
      sv('title', {}, g).textContent = n.name + (n.decoy ? ' (' + t('decoy') + ')' : '') + ' · ' + t('drawing mixed up {o}× · taken for someone else {i}×', { o: n.out, i: n.inn });
      function focus() { svg.classList.add('focus'); edges.forEach(function (p) { p.classList.toggle('hi', p.dataset.a === n.face || p.dataset.b === n.face); });
        [].forEach.call(gN.children, function (x) { x.classList.remove('hi'); }); g.classList.add('hi');
        $('#mixNote').textContent = n.name + ': ' + t('drawing mixed up {o}× · taken for someone else {i}×', { o: n.out, i: n.inn }); }
      g.addEventListener('mouseenter', focus); g.addEventListener('focus', focus); g.addEventListener('click', function (e) { e.stopPropagation(); focus(); });
    });
    svg.addEventListener('mouseleave', unfocus); svg.addEventListener('click', unfocus);
    function unfocus() { svg.classList.remove('focus'); edges.forEach(function (p) { p.classList.remove('hi'); }); [].forEach.call(gN.children, function (x) { x.classList.remove('hi'); }); $('#mixNote').textContent = t('Point at (or tap) a person to see their arrows.'); }
    unfocus();
    $('#mixH').textContent = t('Who got mixed up with whom?');
    $('#mixLegend').textContent = t('Each arrow goes from a drawing\u2019s real artist to the person it was taken for. Thicker = more often. Red arrows end at a decoy.');
    var top = $('#mixTop'); top.textContent = '';
    mx.slice(0, 6).forEach(function (m) {
      var c = rvCard(top, 'mix-card', [m.fromDrawing, m.toFace]);
      rvText(c, 'b', t('{n}× taken for {b}', { n: m.n, b: m.to }));
      rvText(c, 'small', t('Drawing by {a}', { a: m.from }));
    });
    $('#mixTopH').textContent = t('The top mix-ups');
    $('#mixups').hidden = false;
    whenSeen(svg, function () { svg.classList.add('go'); edges.forEach(function (p) { var l = p.getTotalLength(); p.style.strokeDasharray = l; p.style.strokeDashoffset = l; p.getBoundingClientRect(); p.style.strokeDashoffset = 0; }); });
  }
  function winnerPics(r, eyeTop, top) {
    if (!(me && me.loggedIn)) return;
    var byName = {}; (r.reveal || []).forEach(function (x) { byName[x.name] = x; });
    function pics(box, sets) {
      var w = document.createElement('div'); w.className = 'win-pics';
      sets.forEach(function (ids) { var p = document.createElement('div'); p.className = 'win-pair';
        ids.forEach(function (id) { if (!id) return; var im = document.createElement('img'); im.src = MEDIA + id + '.jpg'; im.alt = ''; p.appendChild(im); }); w.appendChild(p); });
      box.insertBefore(w, box.querySelector('.res-sub'));
    }
    var eyeBox = $('#resEye').parentNode, porBox = $('#resPortrait').parentNode;
    if (eyeTop.length && eyeTop.length <= 4) pics(eyeBox, eyeTop.map(function (x) { return [x.face]; }));
    if (top.length && top.length <= 6) pics(porBox, top.map(function (x) { var v = byName[x.name] || {}; return [v.drawing, v.face]; }));
  }
  function buildNav() {
    var nav = $('#resNav'); nav.textContent = '';
    [['winners', '🏆 Winners'], ['facts', '🔢 In numbers'], ['mixups', '🕸️ Mix-ups'], ['myLinks', '✓ Your links'], ['rankings', '📋 Rankings'], ['reveal', '🎨 All drawings'], ['decoys', '🦆 Decoys']].forEach(function (x) {
      var el = document.getElementById(x[0]); if (!el || el.hidden) return;
      var a = document.createElement('a'); a.href = '#' + x[0]; a.textContent = t(x[1]);
      a.addEventListener('click', function (e) { e.preventDefault(); el.scrollIntoView({ behavior: CALM ? 'auto' : 'smooth', block: 'start' }); });
      nav.appendChild(a);
    });
  }
  function confetti() {
    if (CALM || !document.createElement('canvas').getContext) return;
    var cv = document.createElement('canvas'), x = cv.getContext('2d'), W = cv.width = innerWidth, H = cv.height = innerHeight, ps = [], cols = ['#FFC93C', '#FF6B5B', '#7C3AED', '#16A34A', '#141414'];
    cv.className = 'confetti'; document.body.appendChild(cv);
    for (var i = 0; i < 160; i++) ps.push({ x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 4, s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[i % cols.length] });
    var t0 = performance.now();
    (function step(ts) {
      x.clearRect(0, 0, W, H);
      ps.forEach(function (p) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
      if (ts - t0 < 3500) requestAnimationFrame(step); else cv.remove();
    })(t0);
  }
  if ($('#resLoginBtn')) $('#resLoginBtn').addEventListener('click', function () { show('login'); $('#code').focus(); });

  $('#gate').addEventListener('cancel', function (e) { e.preventDefault(); $('#gateStay').click(); });   // Esc = stay

  // ---- I'm done ----
  function dur(ms) {
    if (ms === null || ms === undefined) return 'not started';
    var s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    return (h ? h + ' h ' : '') + (h || m ? m + ' min ' : '') + (s % 60) + ' s';
  }
  function whenSaved() {
    clearTimeout(saveTimer); flush();
    return new Promise(function (resolve, reject) {
      var tries = 0;
      (function wait() {
        if (!dirty && !saving) return resolve();
        if (++tries > 100) return reject();
        setTimeout(wait, 100);
      })();
    });
  }
  $('#doneBtn').addEventListener('click', function () {
    sel = null; paint();
    whenSaved().then(function () { return api('POST', 'done'); }).then(function (r) {
      if (r._status === 403) { return api('GET', 'me').then(route); }
      if (r._status !== 200) { setSaved(t('Not saved: {e}', { e: t(r.error || 'error') }), 'err'); return; }
      T.done = r.doneAt || new Date().toISOString(); if (r.lastChangeAt) T.last = r.lastChangeAt; tick();
      showDone(r.linked, r.total, r.time);
    }).catch(function () { setSaved(t('Not saved yet. Check your connection and try again.'), 'err'); });
  });
  $('#backBtn').addEventListener('click', gate);

  // ---- autosave ----
  function setSaved(text, cls) { var el = $('#saved'); el.textContent = text; el.className = 'saved ' + (cls || ''); }
  function changed() { dirty = true; setSaved(t('Saving…'), 'busy'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 500); }
  function flush() {
    if (saving || !dirty) return;
    saving = true; dirty = false;
    var out = {}; Object.keys(links).forEach(function (d) { if (d !== ownD) out[d] = links[d]; });
    api('PUT', 'links', { links: out }).then(function (r) {
      saving = false;
      if (r._status === 200) { if (r.lastChangeAt) T.last = r.lastChangeAt; setSaved(t('Saved {t}', { t: r.lastChangeAt ? hhmm(r.lastChangeAt) : '' }), ''); if (dirty) flush(); return; }
      if (r._status === 403) { me.phase = 'closed'; setSaved(t('Voting is closed. Your last saved links count.'), 'err'); return; }
      if (r._status === 401) { setSaved(t('Logged out. Reload the page and enter your code.'), 'err'); return; }
      setSaved(t('Not saved: {e}', { e: t(r.error || 'error') }), 'err');
    }).catch(function () {
      saving = false; dirty = true;
      setSaved(t('Not saved yet (no connection). Retrying…'), 'err');
      saveTimer = setTimeout(flush, 3000);
    });
  }
  window.addEventListener('beforeunload', function (e) { if (dirty || saving) { e.preventDefault(); e.returnValue = ''; } });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sel && !$('#zoom').open) { sel = null; paint(); } });
  // just start typing a name on the board: it goes into the filter
  document.addEventListener('keydown', function (e) {
    if ($('#board').hidden || $('#zoom').open || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ') return;
    var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    $('#faceFilter').focus();
  });

  api('GET', 'me').then(route).catch(function () { show('login'); $('#loginErr').textContent = 'No connection.'; });
})();
