// ORGANIC-TAGS-001 (Marc, Dec 15, 2026): one place that builds every tagged
// link into the app. Used by scripts/build.mjs, scripts/make-link.mjs and the
// guard tests, so the format cannot drift.
export const APP = 'https://app.endless-tales.com';
export const SOURCES = ['youtube', 'tiktok', 'instagram', 'site'];

function tagged(path, { source = 'site', campaign, content, extra = {} }) {
  if (!SOURCES.includes(source)) throw new Error(`utm_source must be one of ${SOURCES.join(', ')}`);
  if (!campaign || !content) throw new Error('campaign and content are required');
  const u = new URL(path, APP);
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', 'organic');
  u.searchParams.set('utm_campaign', `organic-${campaign}`);
  u.searchParams.set('utm_content', content);
  return u.toString();
}

// Episode 1 button and every post link: the series' /go link (CANON-12 rule 57).
export function goLink(goCode, content, source = 'site') {
  return tagged('/go', { source, campaign: goCode, content, extra: { v: goCode } });
}

// Free sign-up (nav, sign-up box, pack cards, close).
export function signupLink(content, campaign = 'site') {
  return tagged('/signup', { campaign, content });
}

// Reader end: free sign-up that returns to that series in the app.
export function readerSignupLink(goCode, seriesId, content = 'reader-end') {
  return tagged('/signup', { campaign: goCode, content, extra: { returnTo: `/series/${seriesId}` } });
}

export const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
