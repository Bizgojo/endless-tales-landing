/* ORGANIC-TAGS-001 (Marc, Dec 15, 2026).
   Every link into the app (a[data-tag]) already carries its own tag in the
   HTML, so it works without JavaScript:
     utm_source=site, utm_medium=organic, utm_campaign=organic-<series|site>,
     utm_content=<where on the site>.
   If the visitor arrived with a tag of their own (a post, a bio link), that tag
   wins and is passed on unchanged to every app link, on every page of this
   site, for the rest of the visit. The app keeps the tag on the account at
   sign-up (AD-TAG-EVERY-SIGNUP-001). */
(function () {
  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var STORE = 'et_site_utm';

  function incoming() {
    var q = new URLSearchParams(window.location.search);
    if (q.get('utm_source')) {
      var t = {};
      KEYS.forEach(function (k) { var v = q.get(k); if (v) t[k] = v.slice(0, 120); });
      try { sessionStorage.setItem(STORE, JSON.stringify(t)); } catch (e) {}
      return t;
    }
    try { var s = sessionStorage.getItem(STORE); if (s) return JSON.parse(s); } catch (e) {}
    return null;
  }

  function apply(tag) {
    if (!tag || !tag.utm_source) return;
    var links = document.querySelectorAll('a[data-tag]');
    for (var i = 0; i < links.length; i++) {
      var u = new URL(links[i].getAttribute('href'), window.location.href);
      KEYS.forEach(function (k) { u.searchParams.delete(k); });
      KEYS.forEach(function (k) { if (tag[k]) u.searchParams.set(k, tag[k]); });
      links[i].setAttribute('href', u.toString());
    }
  }

  apply(incoming());
})();
