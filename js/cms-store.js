/* ==========================================================================
   RACEON CMS DATA STORE
   The single network layer for every page script on the site.

   Why this file exists
   --------------------
   Each page used to fetch /api/content (and on the catalog page, /api/products
   and /api/categories) independently, from more than one script, with
   cache:'no-store', so every script on every page view was a guaranteed round
   trip to the backend. A handful of visitors clicking through 3 pages was
   enough to bury the PythonAnywhere worker.

   This module enforces four rules:
     1. ONE in-flight request per endpoint per page load (promise de-duplication):
        two scripts asking for the same data share a single response.
     2. A short sessionStorage cache, so moving between pages in the same visit
        costs ZERO extra requests.
     3. Text is fetched once, up front; the page stays hidden until it lands, so
        visitors never watch placeholder copy flip to the real content.
     4. Images are applied lazily as they approach the viewport, so media that
        is never scrolled to is never requested from the backend at all.

   IMPORTANT: the API base URL is read from localStorage first so it can be
   pointed at a different host without editing code. Do not hard-change it here.
   ========================================================================== */

(function () {
  'use strict';

  if (window.RaceOnStore) return; // already initialised by another script tag

  var API_BASE = (localStorage.getItem('raceon_api_url') ||
                  'https://raceongear.pythonanywhere.com').replace(/\/+$/, '');

  /* Per-endpoint reuse windows.

     /api/content is requested by EVERY page, so caching it is where nearly all
     the traffic saving comes from. A short window keeps admin edits appearing
     quickly while still making a multi-page visit cost one request.

     The catalog endpoints are deliberately NOT cached. A deleted or edited
     product must disappear immediately, sessionStorage is per-tab, so an
     admin deleting a product cannot invalidate a visitor's already-open tab,
     and showing withdrawn products/prices is worse than the extra request.
     These still get in-flight de-duplication, which is what stops the
     simultaneous duplicate calls. */
  var TTL_BY_ENDPOINT = {
    '/api/content': 60 * 1000,
    '/api/products': 0,
    '/api/categories': 0
  };
  var DEFAULT_TTL_MS = 60 * 1000;

  function ttlFor(endpoint) {
    var t = TTL_BY_ENDPOINT[endpoint];
    return (typeof t === 'number') ? t : DEFAULT_TTL_MS;
  }
  var REQUEST_TIMEOUT_MS = 8000;
  /* Absolute ceiling on how long the page may stay hidden waiting for content.
     If the backend is slow or down we reveal the static HTML rather than
     showing a blank page. */
  var PAINT_GATE_MAX_MS = 2500;

  var inflight = {};

  function cacheKey(endpoint) { return 'raceon_cache:' + endpoint; }

  function readCache(endpoint) {
    var ttl = ttlFor(endpoint);
    if (ttl <= 0) return null;
    try {
      var raw = sessionStorage.getItem(cacheKey(endpoint));
      if (!raw) return null;
      var entry = JSON.parse(raw);
      if (!entry || typeof entry.t !== 'number') return null;
      if (Date.now() - entry.t > ttl) return null;
      return entry.d;
    } catch (e) {
      return null;
    }
  }

  function writeCache(endpoint, data) {
    if (ttlFor(endpoint) <= 0) return;
    try {
      sessionStorage.setItem(cacheKey(endpoint), JSON.stringify({ t: Date.now(), d: data }));
    } catch (e) {
      /* quota or private-mode, caching is an optimisation, never a requirement */
    }
  }

  /* Fetch with a hard timeout. AbortSignal.timeout isn't available everywhere,
     so fall back to a manual AbortController. */
  function fetchJson(url) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT_MS);

    /* cache:'no-store' is required, not an optimisation choice. The Flask API
       sends no cache-control headers, so without it the browser may reuse a
       stale JSON body and keep showing products the admin already deleted.
       This costs nothing extra: the sessionStorage/in-flight layers above
       decide WHETHER to request; this only ensures a request that does happen
       returns current data. */
    return fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { 'Accept': 'application/json' }
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).finally(function () {
      clearTimeout(timer);
    });
  }

  /* Core accessor. Returns a promise for the endpoint's JSON.
     opts.fresh, skip the sessionStorage cache (used by the admin panel, which
     must always act on current data). In-flight de-duplication still applies. */
  function get(endpoint, opts) {
    opts = opts || {};

    if (!opts.fresh) {
      var cached = readCache(endpoint);
      if (cached !== null) return Promise.resolve(cached);
    }

    if (inflight[endpoint]) return inflight[endpoint];

    var promise = fetchJson(API_BASE + endpoint)
      .then(function (data) {
        writeCache(endpoint, data);
        return data;
      })
      .finally(function () {
        delete inflight[endpoint];
      });

    inflight[endpoint] = promise;
    return promise;
  }

  function invalidate(endpoint) {
    try {
      if (endpoint) {
        sessionStorage.removeItem(cacheKey(endpoint));
      } else {
        Object.keys(sessionStorage)
          .filter(function (k) { return k.indexOf('raceon_cache:') === 0; })
          .forEach(function (k) { sessionStorage.removeItem(k); });
      }
    } catch (e) {}
  }

  // ────────────────────────────────────────────────────────────────
  // PAINT GATE, hold the first paint until CMS text is in the DOM
  // ────────────────────────────────────────────────────────────────

  var revealed = false;
  var gateTimer = null;

  function installGate() {
    /* Applied to <html> so it takes effect before <body> exists. A <style> tag
       is injected from here rather than living in the stylesheets, so the rule
       can never outlive this script (e.g. if JS is disabled the class is never
       added, and the page renders normally). */
    var style = document.createElement('style');
    style.textContent =
      'html.raceon-loading body{visibility:hidden!important}' +
      'html.raceon-loading::after{content:"";position:fixed;inset:0;background:#fff;z-index:2147483647}';
    (document.head || document.documentElement).appendChild(style);

    document.documentElement.classList.add('raceon-loading');
    gateTimer = setTimeout(reveal, PAINT_GATE_MAX_MS);
  }

  function reveal() {
    if (revealed) return;
    revealed = true;
    if (gateTimer) { clearTimeout(gateTimer); gateTimer = null; }
    document.documentElement.classList.remove('raceon-loading');
  }

  // ────────────────────────────────────────────────────────────────
  // LAZY MEDIA, only request an image once it is near the viewport
  // ────────────────────────────────────────────────────────────────

  var observer = null;
  var pending = new WeakMap();

  function ensureObserver() {
    if (observer || !('IntersectionObserver' in window)) return observer;
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        observer.unobserve(el);
        var fn = pending.get(el);
        pending.delete(el);
        if (fn) fn();
      });
    }, { rootMargin: '300px 0px' }); // start slightly before it scrolls into view
    return observer;
  }

  /* Run `apply` when `el` approaches the viewport. Elements already on screen
     run on the next frame; browsers without IntersectionObserver just run
     immediately (correctness over optimisation). */
  function whenVisible(el, apply) {
    var obs = ensureObserver();
    if (!obs) { apply(); return; }

    var rect = el.getBoundingClientRect();
    var alreadyNear = rect.top < (window.innerHeight + 300) && rect.bottom > -300;
    if (alreadyNear) {
      requestAnimationFrame(apply);
      return;
    }

    pending.set(el, apply);
    obs.observe(el);
  }

  window.RaceOnStore = {
    API_BASE: API_BASE,
    get: get,
    invalidate: invalidate,
    content: function (opts) { return get('/api/content', opts); },
    products: function (opts) { return get('/api/products', opts); },
    categories: function (opts) { return get('/api/categories', opts); },
    reveal: reveal,
    whenVisible: whenVisible
  };

  installGate();
})();
