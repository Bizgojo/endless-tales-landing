// Guard tests for ORGANIC-CLIPS-001 (CANON-99 item 217) short links.
// Run: node --test tests/clips.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { postLinks } from '../clips/tools/links.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const conf = JSON.parse(read('clips/clips.json'));
const live = JSON.parse(read('data/series.json')).go_live_list;
const vercel = JSON.parse(read('vercel.json'));

test('vercel.json and the link register are up to date with clips.json', () => {
  execFileSync('node', ['clips/tools/links.mjs', '--check'], { cwd: new URL('.', root) });
});

test('every post has /p/<post id> -> its tagged /go link (ORGANIC-TAGS-001), checked before the app catch-all', () => {
  const catchAll = vercel.redirects.findIndex((r) => r.source === '/((?!$|stories|assets/).*)');
  assert.ok(catchAll > 0);
  const posts = postLinks().filter((l) => l.go);
  assert.equal(posts.length, conf.clips.length * conf.platforms.length);
  for (const l of posts) {
    assert.match(l.id, /^[a-z]+-e1-(tt|ig|yt)-v\d+$/);
    assert.ok(live.includes(l.go), `${l.go} on the live /go list`);
    const i = vercel.redirects.findIndex((r) => r.source === `/p/${l.id}`);
    assert.ok(i >= 0 && i < catchAll, `/p/${l.id} comes before the catch-all`);
    const r = vercel.redirects[i];
    assert.equal(r.permanent, false);
    const u = new URL(r.destination);
    assert.equal(u.origin + u.pathname, 'https://app.endless-tales.com/go');
    assert.equal(u.searchParams.get('v'), l.go);
    assert.equal(u.searchParams.get('utm_source'), { tt: 'tiktok', ig: 'instagram', yt: 'youtube' }[l.id.split('-')[2]]);
    assert.equal(u.searchParams.get('utm_medium'), 'organic');
    assert.equal(u.searchParams.get('utm_campaign'), `organic-${l.go}`);
    assert.equal(u.searchParams.get('utm_content'), l.id);
  }
});

test('one bio link per platform goes to the tagged website home', () => {
  for (const code of ['tt', 'ig', 'yt']) {
    const r = vercel.redirects.find((x) => x.source === `/p/bio-${code}`);
    assert.ok(r, `bio-${code}`);
    const u = new URL(r.destination);
    assert.equal(u.origin + u.pathname, 'https://www.endless-tales.com/');
    assert.equal(u.searchParams.get('utm_medium'), 'organic');
    assert.equal(u.searchParams.get('utm_content'), `bio-${code}`);
  }
});

test('vercel.json redirects use only fields Vercel accepts', () => {
  for (const r of vercel.redirects) for (const k of Object.keys(r)) assert.ok(['source', 'destination', 'permanent', 'has', 'missing', 'statusCode'].includes(k), k);
});

test('end card says exactly what Marc approved', () => {
  assert.deepEqual(conf.end_card, ['Episodes 1 and 2 free', 'no card']);
  assert.ok(read('clips/tools/render.py').includes("CONF['end_card'][0] + ' · ' + CONF['end_card'][1]"));
});
