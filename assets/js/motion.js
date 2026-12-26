/* CodeGuard motion layer — Anime.js (CDN, MIT) with a no-library fallback.
   Inspired by patterns popularised by Aceternity UI / Magic UI / React Bits
   (spotlight hero, animated text, bento grid, border beam); all code here is
   original vanilla JS written for this project. Scanning never depends on
   this file: if the CDN is blocked or motion is reduced, the page is static
   and fully usable. */
(function () {
  'use strict';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && matchMedia('(pointer:fine)').matches;
  var anime = (!reduce && typeof window.anime === 'function') ? window.anime : null;
  document.documentElement.classList.add(anime ? 'motion-anime' : 'motion-fallback');
  if (reduce) document.documentElement.classList.add('reduced-motion');

  /* ---- spotlight hero: red glow follows the pointer (CSS vars) ---- */
  var hero = document.querySelector('.hero');
  if (hero && fine && !reduce) {
    var raf = 0;
    hero.addEventListener('pointermove', function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        var r = hero.getBoundingClientRect();
        hero.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(2) + '%');
        hero.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(2) + '%');
        raf = 0;
      });
    }, { passive: true });
  }

  /* ---- animated text: rotating threat word (paused when tab hidden) ---- */
  var rot = document.getElementById('threat-rotator');
  if (rot && !reduce) {
    var words = ['hardcoded secrets', 'eval() calls', 'SQL concatenation',
      'innerHTML sinks', 'private keys', 'weak hashing', 'unknown-format tokens'];
    var wi = 0, timer = null;
    var swap = function () {
      wi = (wi + 1) % words.length;
      var done = function () { rot.textContent = words[wi]; };
      if (anime) {
        anime({ targets: rot, translateY: [0, -14], opacity: [1, 0], duration: 260,
          easing: 'easeInQuad', complete: function () {
            done();
            anime({ targets: rot, translateY: [16, 0], opacity: [0, 1],
              duration: 520, easing: 'spring(1, 90, 12, 0)' });
          } });
      } else { done(); }
    };
    var start = function () { if (!timer) timer = setInterval(swap, 2600); };
    var stop = function () { clearInterval(timer); timer = null; };
    document.addEventListener('visibilitychange', function () {
      document.hidden ? stop() : start();
    });
    start();
  }

  /* ---- hero entrance: staggered spring reveal (Anime.js) ---- */
  if (anime) {
    anime({ targets: '.hero-title .line', translateY: [64, 0], opacity: [0, 1],
      delay: anime.stagger(130, { start: 120 }), duration: 1150,
      easing: 'spring(1, 72, 15, 0)' });
    anime({ targets: '.hero-kicker,.hero-sub,.hero-ctas,.hud',
      translateY: [26, 0], opacity: [0, 1],
      delay: anime.stagger(110, { start: 420 }), duration: 900, easing: 'easeOutExpo' });
  }

  /* ---- scroll reveals: bento + cards stagger in; CSS fallback otherwise ---- */
  var groups = document.querySelectorAll('[data-stagger]');
  var revealGroup = function (group) {
    var items = group.querySelectorAll('[data-stagger-item]');
    if (!items.length) return;
    if (anime) {
      anime({ targets: items, translateY: [42, 0], opacity: [0, 1], scale: [.97, 1],
        delay: anime.stagger(95), duration: 950, easing: 'spring(1, 80, 16, 0)' });
    } else {
      items.forEach(function (el, i) {
        el.style.transitionDelay = (i * 80) + 'ms';
        el.classList.add('motion-in');
      });
    }
  };
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { revealGroup(en.target); io.unobserve(en.target); }
      });
    }, { threshold: 0.14 });
    groups.forEach(function (g) {
      if (anime) g.querySelectorAll('[data-stagger-item]').forEach(function (el) { el.style.opacity = '0'; });
      else g.querySelectorAll('[data-stagger-item]').forEach(function (el) { el.classList.add('motion-pre'); });
      io.observe(g);
    });
    /* safety: never leave content hidden if IO misfires */
    setTimeout(function () {
      document.querySelectorAll('[data-stagger-item]').forEach(function (el) {
        if (getComputedStyle(el).opacity === '0') { el.style.opacity = '1'; el.classList.add('motion-in'); }
      });
    }, 3500);
  }

  /* ---- count-up numbers (honest values already in the markup) ---- */
  var nums = document.querySelectorAll('.numbers .num b[data-count]');
  var countUp = function (el) {
    var end = parseInt(el.getAttribute('data-count'), 10);
    if (reduce || isNaN(end)) { el.textContent = end; return; }
    if (anime) {
      var obj = { v: 0 };
      anime({ targets: obj, v: end, round: 1, duration: 1300, easing: 'easeOutExpo',
        update: function () { el.textContent = obj.v; } });
    } else { el.textContent = end; }
  };
  if (nums.length && 'IntersectionObserver' in window && !reduce) {
    var nio = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { countUp(en.target); nio.unobserve(en.target); } });
    }, { threshold: 0.4 });
    nums.forEach(function (n) { nio.observe(n); });
  }

  /* ---- entropy bars fill when the bento card arrives ---- */
  var bars = document.querySelectorAll('.entropy-bar i[data-w]');
  if (bars.length && 'IntersectionObserver' in window) {
    var bio = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var w = en.target.getAttribute('data-w') + '%';
        if (anime) anime({ targets: en.target, width: ['0%', w], duration: 1100,
          delay: 250, easing: 'spring(1, 70, 16, 0)' });
        else en.target.style.width = w;
        bio.unobserve(en.target);
      });
    }, { threshold: 0.4 });
    bars.forEach(function (b) { if (!reduce) b.style.width = '0%'; bio.observe(b); });
  }

  /* ---- spring press feedback on primary actions ---- */
  if (anime && fine) {
    document.querySelectorAll('.primary,.ghost').forEach(function (btn) {
      btn.addEventListener('pointerdown', function () {
        anime({ targets: btn, scale: .96, duration: 160, easing: 'easeOutQuad' });
      });
      btn.addEventListener('pointerup', function () {
        anime({ targets: btn, scale: 1, duration: 650, easing: 'spring(1, 120, 11, 0)' });
      });
      btn.addEventListener('pointerleave', function () {
        anime({ targets: btn, scale: 1, duration: 400, easing: 'easeOutQuad' });
      });
    });
  }
})();
