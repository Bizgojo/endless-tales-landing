// Builds the website from data/series.json:
//   index.html, stories/index.html, stories/<slug>/index.html,
//   assets/reader/<go>.json, sitemap.xml
// Run: node scripts/build.mjs          (writes files)
//      node scripts/build.mjs --check  (fails if any file is out of date)
// No dependencies. Copy follows Marc's approved home page design (Dec 15, 2026).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { goLink, signupLink, readerSignupLink, html, APP } from './links.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(join(ROOT, 'data/series.json'), 'utf8'));
const CHECK = process.argv.includes('--check');
const CONTACT = 'marc@endless-tales.com'; // Marc, Dec 17, 2026.

// Option B (Marc, Dec 15): only series whose /go code is on Marc's live list.
// Rule 4 (item 205) replaces this once cliffhanger_marked exists in the data.
const usesMarks = data.series.some((s) => 'cliffhanger_marked' in s);
const pageSeries = data.series.filter((s) =>
  data.go_live_list.includes(s.go) && (!usesMarks || s.cliffhanger_marked === true));
const featured = pageSeries.filter((s) => s.featured);

// SEARCH-BASICS-001: one public address for the site, used by canonical tags,
// structured data and sitemap.xml. Never carries tracking tags.
const SITE = 'https://www.endless-tales.com';
const ORG = { '@type': 'Organization', name: 'Endless Tales', url: `${SITE}/` };
// Structured data: only facts already shown on the page. No ratings or reviews.
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>\n`;

const PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l10.5-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14z"/></svg>';
const PLAY_LABEL = 'Play Episode 1 · Free · no sign-up to start';

function head({ title, description, url, depth, ld }) {
  const up = '../'.repeat(depth);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${html(title)}</title>
<meta name="description" content="${html(description)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${html(title)}">
<meta property="og:description" content="${html(description)}">
<meta property="og:image" content="${APP}/images/og-share.png">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#09090e">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
${ld ? jsonLd(ld) : ''}</head>
<body>

<nav class="nav">
  <div class="nav-in">
    <a class="brand" href="/"><span class="mark">∞</span>Endless Tales</a>
    <a class="nav-cta" data-tag href="${html(signupLink('nav'))}">Sign up free</a>
  </div>
</nav>
`;
}

function footer(extraScripts = '') {
  return `
<footer>
  <div class="wrap foot-in">
    <span>© 2026 Endless Tales</span>
    <div class="foot-links">
      <a href="${APP}/signin">Sign in</a>
      <a href="${APP}/privacy">Privacy</a>
      <a href="${APP}/terms">Terms</a>
      <a href="mailto:${CONTACT}">Contact</a>
    </div>
  </div>
</footer>

<script src="/assets/tags.js"></script>
${extraScripts}</body>
</html>
`;
}

function storyCard(s, content) {
  return `      <article class="story">
        <a href="/stories/${s.slug}/"><img class="story-cover" src="${html(s.cover)}" alt="${html(s.title)} cover" width="400" height="400" loading="lazy"></a>
        <div class="story-body">
          <p class="story-meta">${html(s.genre)} · ${s.episodes_published} episodes</p>
          <h3 class="story-title"><a href="/stories/${s.slug}/">${html(s.title)}</a></h3>
          <p class="story-hook">“${html(s.hook)}”</p>
          <a class="play-ep1" data-tag href="${html(goLink(s.go, content))}">${PLAY_SVG}${PLAY_LABEL}</a>
        </div>
      </article>`;
}

function hoursLine(p) { return `${p.hours} hours of story`; }

function packCard(p) {
  const cls = p.name === 'Copper Starter' ? 'plan copper' : p.name === 'Platinum' ? 'plan best' : 'plan';
  const eps = Math.floor(p.coins / data.coins_per_episode);
  const slug = p.name.split(' ')[0].toLowerCase();
  return `      <a class="${cls}" data-tag data-pack="${html(p.name)}" href="${html(signupLink(`pack-${slug}`))}">
        <span class="plan-tag">${html(p.tag)}</span>
        <p class="plan-name">${html(p.name)}</p>
        <p class="plan-price">${html(p.price)}</p>
        <p class="plan-note">${p.coins} coins · ${eps} episodes</p>
        <p class="plan-hours">${hoursLine(p)}</p>
        <span class="plan-go">Sign up free →</span>
      </a>`;
}

function homePage() {
  const widow = pageSeries.find((s) => s.reader);
  return head({
    title: 'Endless Tales — Press play. Get lost in a story.',
    description: 'Full-cast audio drama. Episodes 1 and 2 of every series are free. No card to sign up.',
    url: `${SITE}/`,
    depth: 0,
    ld: { ...ORG, email: CONTACT },
  }) + `
<header class="hero">
  <div class="wrap hero-in">
    <p class="eyebrow">Full-cast audio drama</p>
    <h1>Press play.<br>Get lost in <em>a story.</em></h1>
    <p class="lede">Bingeable mysteries, thrillers and romance. Episodes 1 and 2 of every series are free. No card to sign up.</p>
  </div>
</header>

<section id="stories" style="padding-top:8px">
  <div class="wrap">
    <div class="story-grid">
${featured.map((s) => storyCard(s, 'home-card')).join('\n')}
    </div>
    <a class="see-all" href="/stories/">See all series →</a>
  </div>
</section>

<section id="listen-read">
  <div class="wrap modes">
    <div>
      <div class="mode-copy">
        <p class="eyebrow">Listen</p>
        <h2>Built to be listened to.</h2>
        <p>Full cast, music and sound. Made for the car, the gym, the walk home.</p>
      </div>
      <div class="mode-copy">
        <p class="eyebrow">Read</p>
        <h2>Can’t listen right now? Read it.</h2>
        <p>Every series on this site is also an eBook. Try it: here are the first two episodes of ${html(widow.title)}.</p>
      </div>
    </div>
    <div class="phone">
      <div class="reader" data-reader="/assets/reader/${widow.go}.json">
        <div class="reader-top">
          <img src="${html(widow.cover)}" alt="${html(widow.title)} cover" width="46" height="46">
          <div><p class="t">${html(widow.title)}</p><p class="s">${html(widow.author)}</p></div>
        </div>
        <div class="reader-tools">
          <button type="button" data-ep aria-pressed="true">Ep 1</button>
          <button type="button" data-ep aria-pressed="false">Ep 2</button>
          <span class="spacer"></span>
          <button type="button" data-smaller aria-label="Smaller text">A−</button>
          <button type="button" data-bigger aria-label="Bigger text">A+</button>
          <button type="button" data-about-open>About the author</button>
        </div>
        <div class="reader-body">
          <div class="reader-page" tabindex="0" aria-label="${html(widow.title)}, Episodes 1 and 2. Scroll to read."></div>
          <div class="reader-count" aria-hidden="true"><span data-page-label>Loading…</span></div>
        </div>
      </div>
    </div>
    <a id="reader-keep-reading" data-tag hidden href="${html(readerSignupLink(widow.go, widow.series_id))}">Keep reading in the app</a>
    <div class="about" data-about role="dialog" aria-modal="true" aria-label="About the author">
      <div class="about-box">
        <h3>About the author</h3>
        <dl>
          <dt>Author</dt><dd>${html(widow.author)}</dd>
          <dt>Genre</dt><dd>${html(widow.genre)}</dd>
          <dt>Narrator</dt><dd>${html(widow.narrator)}</dd>
        </dl>
        <button type="button" class="about-close">Close</button>
      </div>
    </div>
  </div>
</section>

<section id="sign-up">
  <div class="wrap">
    <div class="signup-box">
      <h2>Sign up free</h2>
      <p class="promise">No credit card · No obligation · No hassle</p>
      <p>Episodes 1 and 2 of every series, free to hear or read.</p>
      <a class="btn-lg" data-tag href="${html(signupLink('signup-box'))}">Sign up free</a>
    </div>
  </div>
</section>

<section id="pricing">
  <div class="wrap">
    <div class="sec-head">
      <p class="eyebrow">Pricing</p>
      <h2>Two episodes free.<br>Then 3 coins an episode.</h2>
      <p>Episodes 1 and 2 of every series are free, with no card to sign up. After that, episodes unlock with coins, 3 coins each. Coins you buy never expire.</p>
    </div>
    <div class="pricing-grid">
${data.packs.map(packCard).join('\n')}
    </div>
    <p class="pack-note">Tap any pack to sign up free. You choose your pack in the app when you reach Episode 3.</p>
    <ul class="coin-promises">
      <li>The price of an episode never changes mid-story.</li>
      <li>Automatic unlock is asked once, at your first purchase, and you can turn it off.</li>
      <li>Every unlock shows the coins it used.</li>
      <li>Coins are never bought automatically.</li>
    </ul>
  </div>
</section>

<section id="questions" style="padding-top:0">
  <div class="wrap">
    <div class="sec-head"><h2>Questions</h2></div>
    <div class="faq">
      <details class="faq-item">
        <summary>What is Endless Tales?</summary>
        <p>Audio drama series with a full cast, music and sound. Episodes 1 and 2 of every series are free.</p>
      </details>
      <details class="faq-item">
        <summary>How long is each episode?</summary>
        <p>About 16 minutes, on average.</p>
      </details>
      <details class="faq-item">
        <summary>Do I need to wait for new episodes?</summary>
        <p>Not for the series on this site. All ${pageSeries[0].episodes_published} episodes of each one are out now.</p>
      </details>
      <details class="faq-item">
        <summary>Can I read the stories too?</summary>
        <p>Yes. Every series on this site is also an eBook in the app.</p>
      </details>
      <details class="faq-item">
        <summary>How do coins work?</summary>
        <p>Episodes 1 and 2 are free. Each episode after that costs 3 coins. Coins you buy never expire, and the price of an episode never changes mid-story. Automatic unlock is asked once, at your first purchase, and you can turn it off. Every unlock shows the coins it used, and coins are never bought automatically.</p>
      </details>
    </div>
  </div>
</section>

<section class="final">
  <div class="wrap">
    <h2>Your next hour<br>already has a story.</h2>
    <a class="btn-lg" data-tag href="${html(signupLink('close'))}">Start listening free</a>
    <p class="fineprint">Episodes 1 and 2 free · 3 coins an episode after that</p>
  </div>
</section>
` + footer('<script src="/assets/reader.js"></script>\n');
}

function allSeriesPage() {
  return head({
    title: 'All series — Endless Tales',
    description: 'Every series: Episodes 1 and 2 free. No card to sign up.',
    url: `${SITE}/stories/`,
    depth: 1,
  }) + `
<section>
  <div class="wrap">
    <a class="back" href="/">← Home</a>
    <div class="sec-head">
      <p class="eyebrow">All series</p>
      <h2>Pick a story. Episode 1 is free.</h2>
      <p>Episodes 1 and 2 of every series are free. No card to sign up.</p>
    </div>
    <div class="story-grid five">
${pageSeries.map((s) => storyCard(s, 'all-series')).join('\n')}
    </div>
  </div>
</section>
` + footer();
}

function seriesPage(s) {
  return head({
    title: `${s.title} — Endless Tales`,
    description: `${s.hook} ${s.genre} audio drama, ${s.episodes_published} episodes. Episodes 1 and 2 free.`,
    url: `${SITE}/stories/${s.slug}/`,
    depth: 2,
    ld: {
      '@type': 'RadioSeries',
      name: s.title,
      description: s.hook,
      url: `${SITE}/stories/${s.slug}/`,
      image: s.cover,
      genre: s.genre,
      numberOfEpisodes: s.episodes_published,
      author: { '@type': 'Person', name: s.author },
      publisher: ORG,
    },
  }) + `
<section>
  <div class="wrap">
    <a class="back" href="/stories/">← All series</a>
    <div class="series-hero">
      <img src="${html(s.cover)}" alt="${html(s.title)} cover" width="420" height="420">
      <div>
        <p class="story-meta">${html(s.genre)} · ${s.episodes_published} episodes</p>
        <h1>${html(s.title)}</h1>
        <p class="story-hook">“${html(s.hook)}”</p>
        <a class="play-ep1" data-tag href="${html(goLink(s.go, 'series-page'))}">${PLAY_SVG}${PLAY_LABEL}</a>
        <dl class="series-facts">
          <dt>Author</dt><dd>${html(s.author)}</dd>
          <dt>Genre</dt><dd>${html(s.genre)}</dd>
          <dt>Narrator</dt><dd>${html(s.narrator)}</dd>
          <dt>Episodes</dt><dd>${s.episodes_published}, all out now</dd>
          <dt>eBook</dt><dd>Yes, every episode</dd>
        </dl>
        <p>Episodes 1 and 2 are free to hear or read. After that, 3 coins an episode. No card to sign up.</p>
      </div>
    </div>
  </div>
</section>
` + footer();
}

function readerJson(s) {
  const episodes = s.reader.map((r) => {
    const text = readFileSync(join(ROOT, r.file), 'utf8').replace(/\s+$/, '');
    const md5 = createHash('md5').update(text, 'utf8').digest('hex');
    if (md5 !== r.md5) throw new Error(`${r.file}: md5 ${md5} does not match the database (${r.md5})`);
    return { episode: r.episode, title: r.title, paragraphs: text.split(/\n\n+/) };
  });
  return JSON.stringify({ series: s.title, author: s.author, episodes }) + '\n';
}

function sitemap() {
  const urls = ['/', '/stories/', ...pageSeries.map((s) => `/stories/${s.slug}/`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join('\n')}
</urlset>
`;
}

const out = new Map();
out.set('sitemap.xml', sitemap());
out.set('index.html', homePage());
out.set('stories/index.html', allSeriesPage());
for (const s of pageSeries) out.set(`stories/${s.slug}/index.html`, seriesPage(s));
for (const s of pageSeries.filter((x) => x.reader)) out.set(`assets/reader/${s.go}.json`, readerJson(s));

let stale = [];
for (const [rel, body] of out) {
  const p = join(ROOT, rel);
  const cur = existsSync(p) ? readFileSync(p, 'utf8') : null;
  if (cur === body) continue;
  if (CHECK) { stale.push(rel); continue; }
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, body);
  console.log('wrote', rel);
}
if (CHECK && stale.length) { console.error('Out of date (run node scripts/build.mjs):', stale.join(', ')); process.exit(1); }
if (CHECK) console.log('build: up to date');
