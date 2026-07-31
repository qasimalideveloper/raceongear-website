/* ==========================================================================
   RACEON, main.js
   ========================================================================== */

/* ── Header scroll behaviour ── */
(function () {
  const header = document.getElementById('header');
  if (!header) return;
  const logo = header.querySelector('.header__logo') || header.querySelector('#headerLogo');
  const THRESHOLD = 60;

  function onScroll () {
    const isScrolled = window.scrollY > THRESHOLD;
    header.classList.toggle('scrolled', isScrolled);
    if (logo) {
      const currentSrc = logo.getAttribute('src') || '';
      const basePrefix = currentSrc.includes('../assets/') ? '../assets/' : 'assets/';
      logo.src = isScrolled ? basePrefix + 'outline_logo.png' : basePrefix + 'logo_with_not_background.png';
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();

/* ── Mobile Nav Toggle ── */
(function () {
  const toggleBtn = document.querySelector('.header__mobile-toggle');
  const navList = document.querySelector('.header__nav-list');
  if (!toggleBtn || !navList) return;

  toggleBtn.addEventListener('click', function () {
    navList.classList.toggle('active');
  });

  navList.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => navList.classList.remove('active'));
  });
})();

/* ── Smooth-scroll for anchor links ── */
(function () {
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
      const id = this.getAttribute('href').slice(1);
      const target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      const headerH = document.getElementById('header')?.offsetHeight ?? 80;
      const top = target.getBoundingClientRect().top + window.scrollY - headerH - 16;
      window.scrollTo({ top, behavior: 'smooth' });
    });
  });
})();

/* ── Quote form, basic UX feedback ── */
(function () {
  const form = document.getElementById('quote-form');
  if (!form) return;

  function showToast(message, isError) {
    const existing = document.querySelector('.raceon-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'raceon-toast';
    toast.textContent = message;
    Object.assign(toast.style, {
      position:      'fixed',
      bottom:        '2rem',
      right:         '2rem',
      background:    isError ? '#B3121B' : '#111111',
      color:         '#FAFAFA',
      fontFamily:    '"Inter", sans-serif',
      fontSize:      '0.9rem',
      fontWeight:    '500',
      letterSpacing: '0.03em',
      padding:       '1rem 1.75rem',
      borderRadius:  '3px',
      boxShadow:     '0 8px 28px rgba(0,0,0,0.25)',
      zIndex:        '9999',
      opacity:       '0',
      transform:     'translateY(10px)',
      transition:    'opacity 0.3s ease, transform 0.3s ease',
      maxWidth:      '340px',
    });

    document.body.appendChild(toast);
    requestAnimationFrame(() => {
      toast.style.opacity   = '1';
      toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
      toast.style.opacity   = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 350);
    }, 4000);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    const name    = form.querySelector('#f-name')?.value.trim();
    const email   = form.querySelector('#f-email')?.value.trim();
    const type    = form.querySelector('#f-type')?.value;
    const message = form.querySelector('#f-message')?.value.trim();

    if (!name || !email || !type || !message) {
      showToast('Please fill in all required fields before sending.', true);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('Please enter a valid email address.', true);
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.textContent = 'Sending…';
      submitBtn.disabled    = true;
    }

    /* Simulate async submission delay. Wire to real API/endpoint here. */
    setTimeout(() => {
      showToast('Inquiry sent, we\'ll be in touch within 24 hours.', false);
      form.reset();
      if (submitBtn) {
        submitBtn.textContent = 'Send Inquiry';
        submitBtn.disabled    = false;
      }
    }, 1400);
  });
})();

/* ── Scroll-reveal: fade-up on enter ── */
(function () {
  if (!('IntersectionObserver' in window)) return;

  const style = document.createElement('style');
  style.textContent = `
    .reveal { opacity: 0; transform: translateY(24px); transition: opacity 0.7s cubic-bezier(0.16,1,0.3,1), transform 0.7s cubic-bezier(0.16,1,0.3,1); }
    .reveal.visible { opacity: 1; transform: translateY(0); }
  `;
  document.head.appendChild(style);

  const targets = document.querySelectorAll(
    '.capability__item .craft__step .b2b__item .stat-strip__item .intro__visual .dark-band__panel'
  );

  targets.forEach(el => el.classList.add('reveal'));

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  targets.forEach(el => observer.observe(el));
})();

/* ════════════════════════════════════
   PREMIUM CURSOR, Red Dot & Trailing Logo
   ════════════════════════════════════ */
(function() {
  let dot  = document.getElementById('cursorDot');
  let logo = document.getElementById('cursorLogo');

  // Determine base asset prefix (supports subfolder pages like body_measurement/)
  const isSubfolder = window.location.pathname.includes('/body_measurement/') || window.location.pathname.includes('\\body_measurement\\');
  const baseAssetPrefix = isSubfolder ? '../assets/' : 'assets/';

  // Auto-create cursor elements if not present in DOM
  if (!dot) {
    dot = document.createElement('div');
    dot.id = 'cursorDot';
    dot.className = 'cursor__dot';
    document.body.appendChild(dot);
  }
  if (!logo) {
    logo = document.createElement('img');
    logo.id = 'cursorLogo';
    logo.className = 'cursor__logo';
    logo.src = baseAssetPrefix + 'logo_with_not_background.png';
    logo.alt = 'Cursor Logo';
    document.body.appendChild(logo);
  }

  let mouseX = -100, mouseY = -100;
  let logoX  = -100, logoY  = -100;
  let isVisible = false;

  function checkIsDarkBackground(el) {
    if (!el) return false;
    const header = document.getElementById('header');
    if (header && header.contains(el)) {
      return !header.classList.contains('scrolled');
    }
    if (el.closest('.hero .products-hero .dark-band, #customizer .customizer-cta .banner-quote .section--dark .footer, footer .btn--primary .btn--red .product-card__img-wrap .product-card__btn--primary .product-cat-card .filter-btn.active')) {
      return true;
    }
    let curr = el;
    while (curr && curr !== document.body && curr !== document.documentElement) {
      const style = window.getComputedStyle(curr);
      const bg = style.backgroundColor;
      const bgImg = style.backgroundImage;

      if (bgImg && bgImg !== 'none' && (bgImg.includes('gradient') || bgImg.includes('radial') || bgImg.includes('linear'))) {
        return true;
      }

      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (m) {
          const brightness = (parseInt(m[1],10)*299 + parseInt(m[2],10)*587 + parseInt(m[3],10)*114) / 1000;
          return brightness < 170;
        }
      }
      curr = curr.parentElement;
    }
    return false;
  }

  function updateCursorLogo(el) {
    const isDark = checkIsDarkBackground(el);
    const targetSrc = isDark ? (baseAssetPrefix + 'logo_with_not_background.png') : (baseAssetPrefix + 'outline_logo.png');
    if (!logo.src.endsWith(isDark ? 'logo_with_not_background.png' : 'outline_logo.png')) {
      logo.src = targetSrc;
    }
  }

  window.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;

    if (!isVisible) {
      isVisible = true;
      dot.style.opacity  = '1';
      logo.style.opacity = '0.9';
    }

    updateCursorLogo(e.target);
  }, { passive: true });

  document.addEventListener('mouseleave', () => {
    dot.style.opacity  = '0';
    logo.style.opacity = '0';
    isVisible = false;
  });

  window.addEventListener('scroll', () => {
    if (!isVisible) return;
    const elUnderCursor = document.elementFromPoint(mouseX, mouseY);
    updateCursorLogo(elUnderCursor);
  }, { passive: true });

  document.addEventListener('mouseover', e => {
    const target = e.target.closest('a, button, input, textarea, select, label, [role="button"] .cap__card .accordion__item .review__card .b2b__sticky .btn');
    if (target) {
      logo.classList.add('cursor__logo--hover');
      dot.classList.add('cursor__dot--hover');
    }
  });

  document.addEventListener('mouseout', e => {
    const target = e.target.closest('a, button, input, textarea, select, label, [role="button"] .cap__card .accordion__item .review__card .b2b__sticky .btn');
    if (target) {
      logo.classList.remove('cursor__logo--hover');
      dot.classList.remove('cursor__dot--hover');
    }
  });

  const lerp = (a, b, t) => a + (b - a) * t;

  function render() {
    if (isVisible) {
      dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      logoX = lerp(logoX, mouseX, 0.12);
      logoY = lerp(logoY, mouseY, 0.12);
      logo.style.transform = `translate3d(${logoX.toFixed(2)}px, ${logoY.toFixed(2)}px, 0)`;
    }
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
})();
