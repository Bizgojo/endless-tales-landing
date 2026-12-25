# endless-tales-landing

The public website, www.endless-tales.com (Vercel). **`main` is live.** Changes reach `main` only by pull request, merged on Marc's word (WEBSITE-VERCEL-001).

## What is here
- `index.html`, `stories/` — built pages. Do not edit by hand: edit `scripts/build.mjs` or `data/series.json`, then run `node scripts/build.mjs`.
- `data/series.json` — the series shown on the site (read-only export from the live database). Pages exist only for series whose `/go` code is on Marc's live list (option B, Marc Dec 15, 2026).
- `data/reader/*.txt` — eBook text of The Widow Who Watched, Episodes 1–2, for the phone reader. Each file's md5 must match the database (the build checks it).
- `assets/` — `site.css`, `tags.js` (passes a visitor's tag on to every app link), `reader.js`, `reader/*.json` (built).
- `scripts/links.mjs` — the one place tagged links are made (ORGANIC-TAGS-001).
- `scripts/make-link.mjs` — tagged `/go` link for a post: `node scripts/make-link.mjs tiktok widow 2027-01-25-tt-widow-01`. Record each in `docs/link-register.csv`.
- `tests/guard.test.mjs` — guard tests; also run on every pull request (`.github/workflows/guard.yml`).
- `robots.txt`, `sitemap.xml` (built) — for search engines (SEARCH-BASICS-001).
- `vercel.json` — `/`, `/stories/`, `/assets/`, `/robots.txt` and `/sitemap.xml` stay on www; every other path redirects to app.endless-tales.com; endless-tales.com redirects to www.
- Older files kept as they were: `privacy.html`, `terms.html` (no longer linked; the footer links the app's own pages), `podcast.xml`, `admin-waitlist.html`, `supabase/`.

## Check before a pull request
```
node scripts/build.mjs --check
node --test tests/guard.test.mjs
```
