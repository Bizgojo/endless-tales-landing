// Makes the tagged /go link for a post (ORGANIC-TAGS-001; posts link straight to /go).
// Usage: node scripts/make-link.mjs <youtube|tiktok|instagram> <go code> <post id>
// Example: node scripts/make-link.mjs tiktok widow 2027-01-25-tt-widow-01
// Then add the row to docs/link-register.csv.
import { readFileSync } from 'node:fs';
import { goLink } from './links.mjs';
const [source, go, post] = process.argv.slice(2);
const live = JSON.parse(readFileSync(new URL('../data/series.json', import.meta.url), 'utf8')).go_live_list;
if (!source || !go || !post) { console.error('Usage: node scripts/make-link.mjs <source> <go code> <post id>'); process.exit(1); }
if (!live.includes(go)) { console.error(`/go code "${go}" is not on Marc's live list: ${live.join(', ')}`); process.exit(1); }
if (!/^[a-z0-9-]+$/.test(post)) { console.error('post id: lowercase letters, digits and dashes only'); process.exit(1); }
console.log(goLink(go, post, source));
