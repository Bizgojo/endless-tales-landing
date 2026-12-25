// Guard tests for the Endless Tales website. Run: node --test tests/
// Each test names the rule it protects. No dependencies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(join(ROOT, 'data/series.json'), 'utf8'));
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

function pages() {
  const out = ['index.html'];
  const walk = (d) => {
    for (const f of readdirSync(join(ROOT, d))) {
      const rel = `${d}/${f}`;
      if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
      else if (f.endsWith('.html')) out.push(rel);
    }
  };
  walk('stories');
  return out;
}
const PAGES = pages();
const hrefs = (s) => [...s.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g)].map((m) => ({ tag: m[0], href: m[1].replace(/&amp;/g, '&') }));
const text = (s) => s.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');

test('built pages are up to date with data/series.json', () => {
  execFileSync(process.execPath, [join(ROOT, 'scripts/build.mjs'), '--check'], { stdio: 'pipe' });
});

test('CANON-12 rules 85 and 88: no trial, subscription or card offer anywhere', () => {
  const banned = /free trial|14[- ]day|fourteen days|\$9\.99\s*\/|\/\s*month|per month|\$79\.99|\/\s*year|subscription|subscribe|card required|card is needed|monthly|annual|founding/i;
  for (const p of PAGES) {
    const m = text(read(p)).match(banned);
    assert.equal(m, null, `${p}: "${m && m[0]}"`);
    for (const { href } of hrefs(read(p))) assert.ok(!/subscribe|plan=/.test(href), `${p}: ${href}`);
  }
});

test('CANON-12 rule 86 + PACK-NAMES-001: five packs, approved names, prices and coins', () => {
  const want = [['Copper Starter', '$0.99', 32], ['Bronze', '$4.99', 38], ['Silver', '$9.99', 86], ['Gold', '$19.99', 185], ['Platinum', '$49.99', 500]];
  const home = read('index.html');
  const cards = [...home.matchAll(/<a class="plan[^"]*" data-tag data-pack="([^"]+)" href="([^"]+)">([\s\S]*?)<\/a>/g)];
  assert.equal(cards.length, 5);
  want.forEach(([name, price, coins], i) => {
    assert.equal(cards[i][1], name);
    assert.ok(cards[i][3].includes(`>${price}<`), `${name} price`);
    assert.ok(cards[i][3].includes(`${coins} coins · ${Math.floor(coins / 3)} episodes`), `${name} coins`);
    assert.ok(cards[i][2].replace(/&amp;/g, '&').startsWith('https://app.endless-tales.com/signup?'), `${name}: a pack card goes to free sign-up`);
  });
  assert.match(cards[0][0], /class="plan copper"/, 'Copper Starter is the green card');
  assert.ok(cards[0][3].includes('Introductory'), 'Copper Starter marked Introductory');
  assert.ok(home.includes('Tap any pack to sign up free. You choose your pack in the app when you reach Episode 3.'));
});

test('CANON-12 rule 84: coin promises in canon wording', () => {
  const home = text(read('index.html'));
  assert.ok(!/(?<!you buy )Coins never expire/i.test(home), 'say "Coins you buy never expire"');
  assert.ok(home.includes('Coins you buy never expire'));
  for (const line of ['The price of an episode never changes mid-story.', 'Coins are never bought automatically.', 'Every unlock shows the coins it used.'])
    assert.ok(home.includes(line), line);
});

test('ORGANIC-TAGS-001: every app link (except sign-in and legal) is tagged', () => {
  for (const p of PAGES) {
    for (const { tag, href } of hrefs(read(p))) {
      if (!href.startsWith('https://app.endless-tales.com')) continue;
      const u = new URL(href);
      if (['/signin', '/privacy', '/terms'].includes(u.pathname)) continue;
      assert.ok(/\bdata-tag\b/.test(tag), `${p}: ${href} lacks data-tag`);
      assert.ok(['youtube', 'tiktok', 'instagram', 'site'].includes(u.searchParams.get('utm_source')), `${p}: ${href}`);
      assert.equal(u.searchParams.get('utm_medium'), 'organic', `${p}: ${href}`);
      assert.match(u.searchParams.get('utm_campaign') || '', /^organic-[a-z0-9-]+$/, `${p}: ${href}`);
      assert.ok(u.searchParams.get('utm_content'), `${p}: ${href}`);
    }
  }
});

test('CANON-12 rules 57 and 60: Episode 1 buttons use a /go code on the live list', () => {
  const live = new Set(data.go_live_list);
  for (const p of PAGES) {
    for (const { tag, href } of hrefs(read(p))) {
      if (!href.startsWith('https://app.endless-tales.com/go')) continue;
      const v = new URL(href).searchParams.get('v');
      assert.ok(live.has(v), `${p}: /go?v=${v} not on the live list`);
      assert.equal(new URL(href).searchParams.get('utm_campaign'), `organic-${v}`);
      assert.match(tag, /class="play-ep1"/);
    }
    for (const m of read(p).matchAll(/class="play-ep1"[^>]*>[\s\S]*?<\/svg>([^<]*)</g))
      assert.equal(m[1], 'Play Episode 1 · Free · no sign-up to start');
  }
});

test('Design b: exactly three featured cards on the home page, then See all series', () => {
  const home = read('index.html');
  const v = [...home.matchAll(/\/go\?v=([a-z]+)/g)].map((m) => m[1]);
  assert.deepEqual(v, ['widow', 'rise', 'miami']);
  assert.ok(home.includes('<a class="see-all" href="/stories/">See all series →</a>'));
});

test('Option B: series pages exist only for series on the live /go list', () => {
  const live = data.series.filter((s) => data.go_live_list.includes(s.go)).map((s) => s.slug).sort();
  const dirs = readdirSync(join(ROOT, 'stories')).filter((f) => statSync(join(ROOT, 'stories', f)).isDirectory()).sort();
  assert.deepEqual(dirs, live);
  for (const s of data.series) assert.equal(existsSync(join(ROOT, 'stories', s.slug, 'index.html')), data.go_live_list.includes(s.go), s.slug);
});

test('Legal pages are linked from the app, never copied', () => {
  for (const p of PAGES) {
    const h = hrefs(read(p)).map((x) => x.href);
    assert.ok(h.includes('https://app.endless-tales.com/privacy') && h.includes('https://app.endless-tales.com/terms'), p);
    assert.ok(!h.some((x) => /privacy\.html|terms\.html/.test(x)), p);
  }
});

test('No duplicate element ids on any page', () => {
  for (const p of PAGES) {
    const ids = [...read(p).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, p);
  }
});

test('CANON-12 rule 69: no grey text', () => {
  const css = read('assets/site.css');
  assert.ok(!/--muted|--dim|#a0a0ad|#6e6e7d/i.test(css));
  for (const m of css.matchAll(/(?<![-\w])color:\s*([^;}]+)/g))
    assert.match(m[1].trim(), /^(#fff(fff)?|var\(--text\)|var\(--ember(-soft)?\)|inherit)$/i, `color: ${m[1]}`);
  for (const p of PAGES) assert.ok(!/style="[^"]*color:/i.test(read(p)), `${p}: inline colour`);
});

test('Only verified claims: no claims that were checked and found false or unchecked', () => {
  const banned = /twenty to thirty|thirty-five minutes|three to four hours|offline|seven-episode series|every story is also an ebook|finished before it goes live/i;
  for (const p of PAGES) { const m = text(read(p)).match(banned); assert.equal(m, null, `${p}: "${m && m[0]}"`); }
});

test('About the author: name, genre and narrator only; never a style reference', () => {
  const home = read('index.html');
  const box = home.match(/<div class="about-box">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...box.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1]), ['Author', 'Genre', 'Narrator']);
  for (const p of PAGES.concat(['data/series.json', 'assets/reader/widow.json']))
    assert.ok(!/author_style|in the style of|style reference|series bible:/i.test(read(p).replace('"_source"', '')) || p === 'data/series.json', p);
  assert.ok(!data.series.some((s) => 'author_style' in s || 'description' in s));
});

test('Reader: Episodes 1-2 only, text matches the database checksum', () => {
  const j = JSON.parse(read('assets/reader/widow.json'));
  assert.deepEqual(j.episodes.map((e) => e.episode), [1, 2]);
  const end = read('index.html').match(/<a id="reader-keep-reading" data-tag hidden href="([^"]+)"/)[1].replace(/&amp;/g, '&');
  const u = new URL(end);
  assert.equal(u.pathname, '/signup', 'reader end goes to free sign-up, not /go');
  assert.equal(u.searchParams.get('returnTo'), '/series/78882d57-fd50-4095-99ab-0a577472eb9a');
});

test('vercel.json: www keeps /, /stories, /assets, robots.txt and sitemap.xml; everything else still goes to the app', () => {
  const v = JSON.parse(read('vercel.json'));
  const rules = v.redirects.filter((r) => r.destination.startsWith('https://app.endless-tales.com'));
  assert.equal(rules.length, 2);
  for (const r of rules) assert.equal(r.source, '/((?!$|stories|assets/|robots\\.txt$|sitemap\\.xml$).*)');
  const apex = v.redirects.find((r) => r.has && r.has[0].value === 'endless-tales.com');
  assert.equal(apex.destination, 'https://www.endless-tales.com/$1', 'endless-tales.com keeps going to www');
});

test('Pack hours are true at the measured Episode 3+ average (Marc, Dec 15: 16.02 min)', () => {
  const avg = data.episode3plus_measured.avg_minutes;
  assert.equal(avg, 16.02);
  const home = read('index.html');
  const want = { 'Copper Starter': '2+', Bronze: '3+', Silver: '7+', Gold: '16+', Platinum: '44+' };
  for (const p of data.packs) {
    assert.equal(p.hours, want[p.name], p.name);
    const hours = Math.floor(p.coins / 3) * avg / 60;
    assert.ok(hours >= parseInt(p.hours, 10), `${p.name}: "${p.hours}" but ${hours.toFixed(2)} h`);
    assert.ok(home.includes(`${p.hours} hours of story`), `${p.name} hours shown`);
  }
});

// LANDING-NOC-001 (Marc, Dec 16, 2026): app /signup without noc=1 is the old
// card path ("Start Your Free Trial", $9.99/mo). Every sign-up link must carry
// noc=1, keep its tags, and the reader-end link keeps its returnTo.
test('Every app /signup link carries noc=1 (no card path)', () => {
  const found = [];
  const files = [...PAGES, ...readdirSync(join(ROOT, 'assets')).filter((f) => f.endsWith('.js')).map((f) => `assets/${f}`)];
  for (const f of files) {
    const src = read(f).replace(/&amp;/g, '&');
    for (const m of src.matchAll(/https:\/\/app\.endless-tales\.com\/signup[^"'`\s<>)]*/g)) {
      found.push(m[0]);
      const u = new URL(m[0]);
      assert.equal(u.searchParams.get('noc'), '1', `${f}: ${m[0]} has no noc=1`);
      if (f.endsWith('.html')) {
        assert.equal(u.searchParams.get('utm_medium'), 'organic', `${f}: ${m[0]} lost its tags`);
        assert.ok(u.searchParams.get('utm_source') && u.searchParams.get('utm_campaign') && u.searchParams.get('utm_content'), `${f}: ${m[0]} lost its tags`);
      }
    }
  }
  // nav + sign-up box + 5 packs + close + reader end on the home page
  const home = read('index.html').replace(/&amp;/g, '&');
  assert.ok((home.match(/app\.endless-tales\.com\/signup\?/g) || []).length >= 9, 'home has all its sign-up links');
  const keep = hrefs(read('index.html')).find((h) => h.tag.includes('reader-keep-reading'));
  assert.ok(keep, 'reader keep-reading link exists');
  const ku = new URL(keep.href);
  assert.equal(ku.searchParams.get('noc'), '1');
  assert.match(ku.searchParams.get('returnTo') || '', /^\/series\/[0-9a-f-]{36}$/, 'reader end keeps returnTo');
  // Relative /signup links would dodge the check above: none allowed.
  for (const p of PAGES) for (const h of hrefs(read(p))) {
    if (/^\/signup\b/.test(h.href)) assert.fail(`${p}: relative /signup link ${h.href}`);
  }
  // Tag forwarding (assets/tags.js) may only replace utm_* keys, never noc.
  const tags = read('assets/tags.js');
  const keys = tags.match(/var KEYS = \[([^\]]+)\]/)[1];
  assert.ok(!keys.includes('noc'), 'tags.js must not touch noc');
  assert.ok(!/searchParams\.delete\((?!k\))/.test(tags), 'tags.js deletes only utm keys');
  assert.ok(found.length >= 10, `found ${found.length} sign-up links`);
});

// READER-LIKE-APP-001 (Marc, Dec 16, 2026): the reader moves like the app's
// eBook reader: one vertical scroll (wheel, trackpad, swipe), no page arrows,
// "N of M" counter pinned at the bottom.
test('Reader scrolls like the app: no page turning, no arrows, "N of M" counter', () => {
  const js = read('assets/reader.js');
  const css = read('assets/site.css');
  const home = read('index.html');
  assert.ok(!/columnWidth|translateX|touchstart|data-prev|data-next/.test(js), 'no paged layout or swipe-to-turn code');
  assert.ok(!/data-prev|data-next|Previous page|Next page/.test(home), 'no page arrows on the page');
  assert.match(css, /\.reader-page\{[^}]*overflow-y:auto/, 'reader text scrolls vertically');
  assert.ok(!/\.reader-page\{[^}]*overflow:hidden/.test(css), 'reader text is not clipped');
  assert.match(js, /\(current\(\) \+ 1\) \+ ' of ' \+ total/, 'counter reads "N of M"');
  assert.ok(!/'Page '/.test(js), 'no "Page N of M" wording');
  assert.match(home, /<div class="reader-count"[^>]*><span data-page-label>/, 'counter pinned under the text');
});

// CONTACT-001 (Marc, Dec 17, 2026): the contact address is marc@endless-tales.com.
test('Contact address is marc@endless-tales.com on every page, no placeholder', () => {
  for (const p of PAGES) {
    const s = read(p);
    assert.ok(!/CONTACT_EMAIL_TBD|data-contact-placeholder/.test(s), `${p}: placeholder left`);
    const mails = hrefs(s).filter((h) => h.href.startsWith('mailto:')).map((h) => h.href);
    assert.deepEqual(mails, ['mailto:marc@endless-tales.com'], `${p}: one Contact link to marc@endless-tales.com`);
  }
});

// SEARCH-BASICS-001 (Marc, Dec 25, 2026): search engines get real files, one
// clean address per page, and structured data that only repeats the page.
const SITE = 'https://www.endless-tales.com';
const pageUrl = (p) => `${SITE}/${p.replace(/index\.html$/, '')}`;

test('Search files stay on www; every other path still goes to the app', () => {
  const rules = JSON.parse(read('vercel.json')).redirects.filter((r) => r.destination.startsWith('https://app.'));
  assert.equal(rules.length, 2);
  for (const r of rules) {
    const re = new RegExp(`^${r.source}$`);
    for (const stay of ['/', '/stories/', '/stories/rerouted/', '/assets/site.css', '/robots.txt', '/sitemap.xml'])
      assert.ok(!re.test(stay), `${stay} must stay on www`);
    for (const go of ['/go', '/signup', '/signin', '/home', '/terms.html', '/podcast.xml', '/admin-waitlist.html', '/data/series.json', '/robots.txt.bak', '/robotsxtxt', '/sitemap.xml/x'])
      assert.ok(re.test(go), `${go} must still go to the app`);
  }
});

test('robots.txt allows crawlers and names the sitemap; sitemap lists exactly the public pages', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^User-agent: \*\nAllow: \/$/m);
  assert.ok(!/^Disallow/m.test(robots));
  assert.ok(robots.includes(`Sitemap: ${SITE}/sitemap.xml`));
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual([...locs].sort(), PAGES.map(pageUrl).sort());
});

test('Every page has one canonical address on www, with no tracking tags', () => {
  for (const p of PAGES) {
    const c = [...read(p).matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(c, [pageUrl(p)], p);
  }
});

test('Structured data: only facts shown on the page; no ratings, reviews or awards', () => {
  const ld = (p) => [...read(p).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const home = ld('index.html');
  assert.equal(home.length, 1);
  assert.equal(home[0]['@type'], 'Organization');
  for (const s of data.series.filter((x) => data.go_live_list.includes(x.go))) {
    const p = `stories/${s.slug}/index.html`;
    const [d, ...more] = ld(p);
    assert.equal(more.length, 0, p);
    assert.equal(d['@type'], 'RadioSeries');
    assert.equal(d.url, pageUrl(p));
    const shown = text(read(p)).replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"');
    for (const v of [d.name, d.description, d.genre, d.author.name, String(d.numberOfEpisodes)]) assert.ok(shown.includes(v), `${p}: "${v}" is not on the page`);
  }
  for (const p of PAGES) assert.ok(!/aggregateRating|"review|"award|interactionStatistic/i.test(read(p)), p);
});

// AUTO-UNLOCK-WORDING-001 (Marc, Dec 25, 2026): say only what the app does today.
test('Automatic unlock wording is true: off unless the listener says yes', () => {
  const home = text(read('index.html'));
  assert.equal(home.split('Automatic unlock stays off unless you say yes, and you can turn it off any time.').length - 1, 2);
  for (const p of PAGES) assert.ok(!/asked once|at your first purchase/i.test(text(read(p))), p);
});
