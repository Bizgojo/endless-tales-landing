// ORGANIC-CLIPS-001 + ORGANIC-TAGS-001: the short links on each post's end
// card. www.endless-tales.com/p/<post id> redirects to the series' tagged
// /go link (Marc, Dec 18, 2026: "short website links that pass the tag on to
// /go, plus a bio link per platform").
//   node clips/tools/links.mjs          -> print every post link
//   node clips/tools/links.mjs --write  -> update vercel.json and docs/link-register.csv
//   node clips/tools/links.mjs --check  -> fail if they are out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { goLink } from '../../scripts/links.mjs';

const root = new URL('../../', import.meta.url);
const conf = JSON.parse(readFileSync(new URL('clips/clips.json', root), 'utf8'));
const live = JSON.parse(readFileSync(new URL('data/series.json', root), 'utf8')).go_live_list;
const CODE = { tiktok: 'tt', instagram: 'ig', youtube: 'yt' };

export function postLinks() {
  const out = [];
  for (const c of conf.clips) {
    if (!live.includes(c.go)) throw new Error(`${c.slug}: /go code ${c.go} is not on the live list`);
    for (const p of conf.platforms) {
      const id = `${c.go}-e1-${CODE[p]}-v${c.version}`;
      out.push({ id, platform: p, go: c.go, link: goLink(c.go, id, p) });
    }
  }
  // One bio link per platform: the website home, tagged; the site passes the tag on (ORGANIC-TAGS-001 point 2).
  for (const p of conf.platforms) {
    const id = `bio-${CODE[p]}`;
    const u = new URL('https://www.endless-tales.com/');
    u.searchParams.set('utm_source', p);
    u.searchParams.set('utm_medium', 'organic');
    u.searchParams.set('utm_campaign', 'organic-site');
    u.searchParams.set('utm_content', id);
    out.push({ id, platform: p, go: '', link: u.toString() });
  }
  return out;
}

export function redirects() {
  return postLinks().map((l) => ({ source: `/p/${l.id}`, destination: l.link, permanent: false }));
}

function vercelWith(v) {
  const kept = v.redirects.filter((r) => !r.source.startsWith('/p/'));
  // After the apex -> www rule, before the catch-alls that send everything else to the app.
  const at = kept.findIndex((r) => r.source === '/((?!$|stories|assets/).*)');
  return { ...v, redirects: [...kept.slice(0, at), ...redirects(), ...kept.slice(at)] };
}

function register(csv) {
  const lines = csv.trimEnd().split('\n');
  const have = new Set(lines.slice(1).map((l) => l.split(',')[3]));
  for (const l of postLinks()) if (!have.has(l.id)) lines.push(['', l.platform, l.go, l.id, l.link, 'Marc'].join(','));
  return lines.join('\n') + '\n';
}

const mode = process.argv[2];
if (mode === '--write' || mode === '--check') {
  const vPath = new URL('vercel.json', root), rPath = new URL('docs/link-register.csv', root);
  const v = readFileSync(vPath, 'utf8'), r = readFileSync(rPath, 'utf8');
  const v2 = JSON.stringify(vercelWith(JSON.parse(v)), null, 2) + '\n', r2 = register(r);
  if (mode === '--write') { writeFileSync(vPath, v2); writeFileSync(rPath, r2); console.log('vercel.json and docs/link-register.csv updated'); }
  else if (v !== v2 || r !== r2) { console.error('clip links out of date: run node clips/tools/links.mjs --write'); process.exit(1); }
  else console.log('clip links: up to date');
} else if (import.meta.url === `file://${process.argv[1]}`) {
  for (const l of postLinks()) console.log(`www.endless-tales.com/p/${l.id}  ->  ${l.link}`);
}
