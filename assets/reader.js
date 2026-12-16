/* Phone reader: the real eBook text of Episodes 1 and 2 only (Marc, Dec 15,
   2026). Text comes from /assets/reader/<id>.json, built by scripts/build.mjs
   from data/reader/*.txt, whose md5 matches the live database.

   READER-LIKE-APP-001 (Marc, Dec 16, 2026): moves like the app's own eBook
   reader (components/player/CanonicalPlayer.tsx, PROSE modal, read only):
   - one continuous vertical scroll, chapter after chapter, so mouse wheel,
     trackpad, finger swipe and keys (arrows, Page Up/Down, Space) all work;
   - no page arrows, no tap zones;
   - counter pinned at the bottom centre, "N of M", where M is the number of
     paragraphs and N the first paragraph fully in view (M at the very end);
   - "Chapter N" label, chapter title, Literata/Georgia text, line height
     1.85, first paragraph not indented, the rest 1.5em; A−/A+ steps of 1
     from 13 to 26, starting at 17.
   Ep 1 / Ep 2 jump to that chapter. After Episode 2: "Keep reading in the
   app" -> tagged free sign-up (noc=1) that returns to that series in the app.
   About the author: name, genre, narrator only. */
(function () {
  var root = document.querySelector('[data-reader]');
  if (!root) return;
  var page = root.querySelector('.reader-page');
  var label = root.querySelector('[data-page-label]');
  var tabs = root.querySelectorAll('[data-ep]');
  var MIN = 13, MAX = 26;
  var size = 17;
  var smaller = root.querySelector('[data-smaller]');
  var bigger = root.querySelector('[data-bigger]');
  var paras = [], chapters = [], total = 1, ticking = false;

  function el(tag, text) { var e = document.createElement(tag); if (text) e.textContent = text; return e; }

  function render(book) {
    page.innerHTML = '';
    var ix = 0;
    book.episodes.forEach(function (e) {
      var sec = el('section'); sec.className = 'reader-chapter';
      var lab = el('div', 'Chapter ' + e.episode); lab.className = 'reader-label';
      sec.appendChild(lab);
      sec.appendChild(el('h3', e.title));
      e.paragraphs.forEach(function (t) {
        var p = el('p', t);
        p.setAttribute('data-para-index', String(ix++));
        sec.appendChild(p);
        paras.push(p);
      });
      page.appendChild(sec);
      chapters.push(sec);
    });
    total = Math.max(1, paras.length);
    var end = el('div'); end.className = 'reader-end';
    end.appendChild(el('p', 'End of Episode ' + book.episodes[book.episodes.length - 1].episode + '. Episodes 1 and 2 are free to hear or read.'));
    var tpl = document.getElementById('reader-keep-reading');
    var a = el('a', 'Keep reading in the app');
    a.className = 'btn';
    a.href = tpl ? tpl.href : 'https://app.endless-tales.com/signup?noc=1';
    end.appendChild(a);
    page.appendChild(end);
    applySize();
    update();
  }

  // Same rule as the app's currentProsePosition().
  function current() {
    var box = page.getBoundingClientRect();
    var pick = -1, fallback = -1;
    for (var i = 0; i < paras.length; i++) {
      var r = paras[i].getBoundingClientRect();
      if (fallback < 0 && r.bottom > box.top + 12) fallback = i;
      if (r.top >= box.top + 4 && r.bottom <= box.bottom - 58) { pick = i; break; }
      if (r.top > box.bottom) break;
    }
    var n = pick >= 0 ? pick : Math.max(0, fallback);
    var atEnd = page.scrollTop + page.clientHeight >= page.scrollHeight - 8;
    return atEnd ? total - 1 : n;
  }

  function update() {
    ticking = false;
    if (!paras.length) return;
    label.textContent = (current() + 1) + ' of ' + total;
    var ch = 0;
    for (var i = 0; i < chapters.length; i++) if (chapters[i].offsetTop - 8 <= page.scrollTop + 1) ch = i;
    for (var j = 0; j < tabs.length; j++) tabs[j].setAttribute('aria-pressed', String(j === ch));
  }

  function applySize() {
    page.style.fontSize = size + 'px';
    smaller.disabled = size <= MIN;
    bigger.disabled = size >= MAX;
  }

  // Keep the paragraph you were reading in place when the text size changes.
  function resize(d) {
    var n = paras.length ? current() : 0;
    size = Math.max(MIN, Math.min(MAX, size + d));
    applySize();
    if (paras[n] && n > 0) page.scrollTop = paras[n].offsetTop - 8;
    update();
  }

  page.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }, { passive: true });
  smaller.addEventListener('click', function () { resize(-1); });
  bigger.addEventListener('click', function () { resize(1); });
  for (var i = 0; i < tabs.length; i++) (function (i) {
    tabs[i].addEventListener('click', function () {
      if (chapters[i]) page.scrollTop = i === 0 ? 0 : chapters[i].offsetTop - 8;
      update();
    });
  })(i);
  window.addEventListener('resize', function () { update(); });

  var about = document.querySelector('[data-about]');
  root.querySelector('[data-about-open]').addEventListener('click', function () { about.classList.add('show'); about.querySelector('.about-close').focus(); });
  about.querySelector('.about-close').addEventListener('click', function () { about.classList.remove('show'); });
  about.addEventListener('click', function (e) { if (e.target === about) about.classList.remove('show'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') about.classList.remove('show'); });

  fetch(root.getAttribute('data-reader'))
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(render)
    .catch(function () { label.textContent = 'The reader could not load. Sign up free to read in the app.'; });
})();
