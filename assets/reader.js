/* Phone reader: the real eBook text of Episodes 1 and 2 only (Marc, Dec 15,
   2026). Text comes from /assets/reader/<id>.json, built by scripts/build.mjs
   from data/reader/*.txt, whose md5 matches the live database.
   Page turning, text size, About the author (name, genre, narrator only).
   After Episode 2: "Keep reading in the app" -> tagged free sign-up that
   returns to that series in the app. */
(function () {
  var root = document.querySelector('[data-reader]');
  if (!root) return;
  var page = root.querySelector('.reader-page');
  var flow = document.createElement('div');
  flow.className = 'reader-flow';
  page.appendChild(flow);
  var label = root.querySelector('[data-page-label]');
  var prev = root.querySelector('[data-prev]');
  var next = root.querySelector('[data-next]');
  var tabs = root.querySelectorAll('[data-ep]');
  var sizes = [16, 18, 20, 23];
  var sizeIx = 1;
  var GAP = 36;
  var book = null, ep = 0, pg = 0, pages = 1;

  function el(tag, text) { var e = document.createElement(tag); if (text) e.textContent = text; return e; }

  function render() {
    flow.innerHTML = '';
    var e = book.episodes[ep];
    flow.appendChild(el('h3', 'Episode ' + e.episode + ': ' + e.title));
    e.paragraphs.forEach(function (p) { flow.appendChild(el('p', p)); });
    var end = el('div'); end.className = 'reader-end';
    if (ep < book.episodes.length - 1) {
      end.appendChild(el('p', 'End of Episode ' + e.episode + '.'));
      var b = el('button', 'Read Episode ' + book.episodes[ep + 1].episode);
      b.className = 'btn'; b.type = 'button';
      b.addEventListener('click', function () { show(ep + 1); });
      end.appendChild(b);
    } else {
      end.appendChild(el('p', 'End of Episode ' + e.episode + '. Episodes 1 and 2 are free to hear or read.'));
      var tpl = document.getElementById('reader-keep-reading');
      var a = el('a', 'Keep reading in the app');
      a.className = 'btn';
      a.href = tpl ? tpl.href : 'https://app.endless-tales.com/signup?noc=1';
      end.appendChild(a);
    }
    flow.appendChild(end);
    layout();
  }

  function layout() {
    var w = page.clientWidth - 36;
    flow.style.fontSize = sizes[sizeIx] + 'px';
    flow.style.height = (page.clientHeight - 32) + 'px';
    flow.style.columnWidth = w + 'px';
    flow.style.columnGap = GAP + 'px';
    flow.style.columnFill = 'auto';
    flow.style.transition = 'none';
    flow.style.transform = 'translateX(0)';
    pages = Math.max(1, Math.round((flow.scrollWidth + GAP) / (w + GAP)));
    if (pg > pages - 1) pg = pages - 1;
    turn(pg);
  }

  function turn(n) {
    pg = Math.max(0, Math.min(pages - 1, n));
    var w = page.clientWidth - 36;
    flow.style.transform = 'translateX(' + (-pg * (w + GAP)) + 'px)';
    label.textContent = 'Page ' + (pg + 1) + ' of ' + pages;
    prev.disabled = pg === 0;
    next.disabled = pg === pages - 1;
  }

  function show(n) {
    ep = n; pg = 0;
    for (var i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-pressed', String(i === n));
    render();
  }

  prev.addEventListener('click', function () { turn(pg - 1); });
  next.addEventListener('click', function () { turn(pg + 1); });
  root.querySelector('[data-smaller]').addEventListener('click', function () { if (sizeIx > 0) { sizeIx--; layout(); } });
  root.querySelector('[data-bigger]').addEventListener('click', function () { if (sizeIx < sizes.length - 1) { sizeIx++; layout(); } });
  for (var i = 0; i < tabs.length; i++) (function (i) { tabs[i].addEventListener('click', function () { show(i); }); })(i);

  var startX = null;
  page.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
  page.addEventListener('touchend', function (e) {
    if (startX === null) return;
    var dx = e.changedTouches[0].clientX - startX; startX = null;
    if (Math.abs(dx) > 40) turn(pg + (dx < 0 ? 1 : -1));
  });
  page.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') turn(pg + 1);
    if (e.key === 'ArrowLeft') turn(pg - 1);
  });
  window.addEventListener('resize', function () { if (book) layout(); });

  var about = document.querySelector('[data-about]');
  root.querySelector('[data-about-open]').addEventListener('click', function () { about.classList.add('show'); about.querySelector('.about-close').focus(); });
  about.querySelector('.about-close').addEventListener('click', function () { about.classList.remove('show'); });
  about.addEventListener('click', function (e) { if (e.target === about) about.classList.remove('show'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') about.classList.remove('show'); });

  fetch(root.getAttribute('data-reader'))
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (j) { book = j; show(0); })
    .catch(function () { label.textContent = 'The reader could not load. Sign up free to read in the app.'; });
})();
