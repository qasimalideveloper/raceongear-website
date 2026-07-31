/* ==========================================================================
   RACEON PUBLIC CMS CLIENT
   Applies backend-managed copy and media to the static markup.

   All network access goes through RaceOnStore (js/cms-store.js), which
   guarantees a single shared /api/content request per page load and reuses it
   across page navigations. Text is applied first and the page is revealed
   immediately after; images are deferred until they approach the viewport so
   off-screen media never costs a backend request.
   ========================================================================== */

(function () {
  'use strict';

  var Store = window.RaceOnStore;
  if (!Store) {
    console.error('cms-store.js must load before cms-client.js');
    return;
  }

  var API_BASE = Store.API_BASE;

  /* Uploaded media is stored as a root-relative path ("/uploads/x.png") and has
     to be resolved against the backend host; bundled assets ("assets/x.png")
     and absolute URLs are used as-is. */
  function resolveUrl(url) {
    if (!url) return url;
    if (url.charAt(0) === '/') return API_BASE + url;
    return url;
  }

  /* Apply an image value to an element, whichever shape it is:
     - an <img>            → swap src
     - a wrapper w/ <img>  → swap the child's src
     - a plain block       → set it as a cover background (used for hero/section
                             backgrounds) */
  function applyImage(el, rawVal) {
    var val = resolveUrl(rawVal);
    if (!val) return;

    if (el.tagName === 'IMG') {
      el.decoding = 'async';
      el.src = val;
      return;
    }

    var childImg = el.querySelector('img');
    if (childImg) {
      childImg.decoding = 'async';
      childImg.src = val;
    }
    el.style.backgroundImage = "url('" + val + "')";
    // Only supply framing when the stylesheet hasn't already defined it,
    // otherwise we'd clobber deliberate art direction (e.g. the About hero's
    // "center 20%" crop) with a generic centre crop.
    var cs = window.getComputedStyle(el);
    if (cs.backgroundSize === 'auto' || cs.backgroundSize === 'auto auto') {
      el.style.backgroundSize = 'cover';
      el.style.backgroundPosition = 'center';
      el.style.backgroundRepeat = 'no-repeat';
    }
    el.classList.add('has-bg-image');
  }


  /* Colour the final word of the hero headline. The title text is admin-managed,
     so this runs after the CMS value is applied rather than being baked into the
     markup. Skipped when the admin has written their own markup (a "<" in the
     value), so a hand-authored title is never rewritten. */
  function accentLastWord(el) {
    if (!el) return;

    var pencil = el.querySelector('.cms-pencil-btn');
    var clone = el.cloneNode(true);
    var p = clone.querySelector('.cms-pencil-btn');
    if (p) p.remove();

    if (clone.innerHTML.indexOf('<') !== -1) return;   // author supplied markup

    var text = clone.textContent.replace(/\s+/g, ' ').trim();
    var parts = text.split(' ');
    if (parts.length < 2) return;                      // single word: leave alone

    var last = parts.pop();
    var doc = document.createDocumentFragment();
    doc.appendChild(document.createTextNode(parts.join(' ') + ' '));
    var span = document.createElement('span');
    span.className = 'accent';
    span.textContent = last;
    doc.appendChild(span);

    el.textContent = '';
    el.appendChild(doc);
    if (pencil) el.appendChild(pencil);               // keep the admin affordance
  }

  function applyContent(contentMap) {
    var imageJobs = [];

    document.querySelectorAll('[data-cms-key]').forEach(function (el) {
      var key = el.getAttribute('data-cms-key');
      var cmsType = el.getAttribute('data-cms-type') || 'text';
      var entry = contentMap[key];
      if (!entry) return;

      var val = entry.value;

      if (cmsType === 'text') {
        el.innerHTML = val;
      } else if (cmsType === 'image') {
        // Collected, not applied, deferred until near the viewport below.
        imageJobs.push({ el: el, val: val });
      } else if (cmsType === 'video') {
        if (el.tagName === 'VIDEO') {
          imageJobs.push({ el: el, val: val, video: true });
        }
      }
    });

    accentLastWord(document.querySelector('[data-cms-key="hero_title"]'));

    // Text is in place, let the page paint. Media streams in behind it.
    Store.reveal();

    imageJobs.forEach(function (job) {
      Store.whenVisible(job.el, function () {
        if (job.video) {
          applyVideo(job.el, job.val);
        } else {
          applyImage(job.el, job.val);
        }
      });
    });

    applyHeroBackground(contentMap['hero_bg']);
  }

  function applyVideo(el, rawVal) {
    var url = resolveUrl(rawVal);
    if (!url) return;
    var srcEl = el.querySelector('source');
    if (srcEl) srcEl.src = url;
    else el.src = url;
    el.load();
  }

  /* The hero sits at the top of every page, so it is always "visible", so apply
     it directly rather than paying for an observer round trip.

     The default hero is a static <img id="heroBgImage">. An admin can replace
     it with another image (swap the src) or with a video (build the <video>,
     which no longer exists in the markup). Both branches keep the .hero__video
     class so the crop and colour treatment stay identical either way. */
  function applyHeroBackground(heroBg) {
    if (!heroBg) return;

    var url = resolveUrl(heroBg.value);
    var type = heroBg.type || 'image';
    var wrap = document.getElementById('heroBgWrap');
    if (!wrap || !url) return;

    var img = document.getElementById('heroBgImage');
    var vid = document.getElementById('heroBgVideo');

    if (type === 'video') {
      if (img) img.style.display = 'none';

      if (!vid) {
        vid = document.createElement('video');
        vid.id = 'heroBgVideo';
        vid.className = 'hero__video';
        vid.autoplay = true;
        vid.muted = true;
        vid.loop = true;
        vid.setAttribute('playsinline', '');
        wrap.appendChild(vid);
      }
      vid.style.display = '';

      var srcEl = document.getElementById('heroBgSource') || vid.querySelector('source');
      if (srcEl) srcEl.src = url;
      else vid.src = url;
      vid.load();
      vid.play().catch(function () {});
      wrap.style.backgroundImage = '';
    } else if (type === 'image') {
      if (vid) vid.style.display = 'none';

      if (img) {
        // Preferred path, keeps the object-fit/filter treatment.
        img.style.display = '';
        img.src = url;
        wrap.style.backgroundImage = '';
      } else {
        wrap.style.backgroundImage = "url('" + url + "')";
        wrap.style.backgroundSize = 'cover';
        wrap.style.backgroundPosition = 'center';
        wrap.style.backgroundRepeat = 'no-repeat';
      }
    }
  }

  function init() {
    Store.content()
      .then(applyContent)
      .catch(function () {
        // Backend unreachable, the static HTML already in the page is a valid
        // fallback for copy, so show it rather than blocking on a retry.
        console.log('Backend offline, displaying default static website content.');
        accentLastWord(document.querySelector('[data-cms-key="hero_title"]'));
        Store.reveal();
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
