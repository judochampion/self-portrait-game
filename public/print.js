/* Fills the drawing sheet and the poster with the texts from config.json. */
(function () {
  'use strict';
  var T = {
    en: {
      rules: 'Draw <b>yourself</b> inside the frame, with a black marker. <b>No name, initials or text</b> in the frame. Tip: add something that says more about you (your dog, your bike, a cone of fries...).',
      name: 'Name:', ok: 'My drawing and my profile photo may be used in this game, and both are deleted afterwards.',
      fair: "Keep it fair: don't show your drawing to anyone!", hand: 'Hand in your sheet {handIn} by {handInBy}. Your personal code for the game follows later.',
      sub: 'Can you recognise your colleagues when they draw themselves?',
      s1: 'Get a sheet {getSheet}. Taking part costs {price}.', s2: 'Draw yourself with a black marker. No name, no text.', s3: 'Hand it in {handIn}, by {handInBy}. Tell no one which one is yours!', s4: 'Then match every drawing to the right colleague, online.',
      when: 'The game is open from {opens} to {closes}.', cause: 'All proceeds go to {charity}.'
    },
    nl: {
      rules: 'Teken <b>jezelf</b> in het kader, met een zwarte stift. <b>Geen naam, initialen of tekst</b> in het kader. Tip: teken er iets bij dat meer over jou vertelt (je hond, je fiets, een puntzak friet...).',
      name: 'Naam:', ok: 'Mijn tekening en mijn profielfoto mogen in dit spel gebruikt worden. Beide worden daarna gewist.',
      fair: 'Speel eerlijk: toon je tekening aan niemand!', hand: 'Stop je blad {handIn}, ten laatste {handInBy}. Je persoonlijke code voor het spel volgt later.',
      sub: 'Herken jij je collega\'s als ze zichzelf tekenen?',
      s1: 'Haal een blad {getSheet}. Meedoen kost {price}.', s2: 'Teken jezelf met een zwarte stift. Geen naam, geen tekst.', s3: 'Stop je blad {handIn}, ten laatste {handInBy}. Vertel niemand welke tekening van jou is!', s4: 'Koppel daarna online elke tekening aan de juiste collega.',
      when: 'Het spel is open van {opens} tot {closes}.', cause: 'De volledige opbrengst gaat naar {charity}.'
    },
    pt: {
      rules: 'Desenha-te <b>a ti</b> dentro da moldura, com um marcador preto. <b>Sem nome, iniciais ou texto</b> na moldura. Dica: acrescenta algo que diga mais sobre ti (o teu cão, a tua bicicleta...).',
      name: 'Nome:', ok: 'O meu desenho e a minha foto de perfil podem ser usados neste jogo. Ambos são apagados no fim.',
      fair: 'Joga limpo: não mostres o teu desenho a ninguém!', hand: 'Entrega a folha {handIn} até {handInBy}. O teu código pessoal para o jogo segue mais tarde.',
      sub: 'Reconheces os teus colegas quando eles se desenham a si próprios?',
      s1: 'Pede uma folha {getSheet}. Participar custa {price}.', s2: 'Desenha-te com um marcador preto. Sem nome, sem texto.', s3: 'Entrega-a {handIn} até {handInBy}. Não digas a ninguém qual é a tua!', s4: 'Depois, liga cada desenho ao colega certo, online.',
      when: 'O jogo está aberto de {opens} a {closes}.', cause: 'Todas as receitas vão para {charity}.'
    }
  };
  var LOCALE = { en: 'en-GB', nl: 'nl-BE', pt: 'pt-PT' };
  function esc(s) { return String(s === undefined ? '…' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  fetch('/api/me').then(function (r) { return r.json(); }).then(function (m) {
    var s = m.site, L = T[s.language], v = { charity: s.charity };
    Object.keys(s.sheet).forEach(function (k) { v[k] = s.sheet[k]; });
    var from = new Date(s.opensAt), to = new Date(s.closesAt), time = { hour: '2-digit', minute: '2-digit' }, full = { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' };
    v.opens = from.toLocaleString(LOCALE[s.language], full);
    v.closes = to.toLocaleString(LOCALE[s.language], from.toDateString() === to.toDateString() ? time : full);
    function t(k) { return L[k].replace(/\{(\w+)\}/g, function (x, n) { return esc(v[n]); }); }
    document.documentElement.lang = s.language;
    var html, n = 1;
    if (document.body.dataset.page === 'sheet') {
      n = Math.max(1, Math.min(100, +new URLSearchParams(location.search).get('n') || 1));
      html = '<section class="page"><h1>' + esc(s.title) + '</h1><p class="rules">' + t('rules') + '</p><div class="frame"><span>15 × 15 cm</span></div>' +
        '<div class="name">' + t('name') + ' <i></i></div><div class="tick"><i></i><span>' + t('ok') + '</span></div>' +
        '<div class="bottom"><p class="fair">' + t('fair') + '</p><p>' + t('hand') + '</p></div></section>';
    } else {
      html = '<section class="page poster"><h1>' + esc(s.title) + '</h1><p class="sub">' + t('sub') + '</p><ol>' + ['s1', 's2', 's3', 's4'].map(function (k) { return '<li>' + t(k) + '</li>'; }).join('') +
        '</ol><p class="when">' + t('when') + '</p><p class="cause">' + t('cause') + '</p></section>';
    }
    document.body.innerHTML = new Array(n + 1).join(html);
  });
})();
