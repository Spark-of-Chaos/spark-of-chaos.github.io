/* Spark of Chaos — site.js
   Progressive enhancement only. Every behaviour is independently guarded so a
   failure in one cannot break another. No dependencies. */
(function () {
  'use strict';

  // Flag JS availability first, so CSS can hide things that need JS to reveal.
  document.documentElement.setAttribute('data-js', '');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function guard(name, fn) {
    try { fn(); } catch (err) { console.error('[site.js] ' + name + ' failed', err); }
  }

  /* --- Mobile navigation ------------------------------------------------- */
  guard('nav', function () {
    var toggle = document.querySelector('.nav__toggle');
    var panel = document.querySelector('.nav__panel');
    if (!toggle || !panel) return;

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', String(open));
      panel.toggleAttribute('data-open', open);
    }

    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });

    document.addEventListener('click', function (e) {
      if (toggle.getAttribute('aria-expanded') !== 'true') return;
      if (panel.contains(e.target) || toggle.contains(e.target)) return;
      setOpen(false);
    });

    panel.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false);
    });
  });

  /* --- Footer fire ------------------------------------------------------- */
  // Embers rise from the flame's base in a spiral: out to the right, round
  // underneath (the front of the turn, drawn lower and larger), out to the
  // left, then up, tightening as they climb. Each ember's colour runs along the
  // logo's spark ramp (--spark-1 blue-green at the base to --spark-7 at the
  // tip). Without JS or under reduced motion the static flame.svg shows instead.
  guard('fire', function () {
    var canvas = document.querySelector('.site-footer__fire');
    if (!canvas || !canvas.getContext) return;
    if (reduceMotion.matches) return;

    // The ramp comes from the CSS tokens so no colour lives in this file.
    var styles = getComputedStyle(document.documentElement);
    var ramp = [];
    for (var n = 1; n <= 7; n++) {
      var hex = styles.getPropertyValue('--spark-' + n).trim();
      if (/^#[0-9a-f]{6}$/i.test(hex)) {
        ramp.push([1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }));
      }
    }
    if (ramp.length < 2) return; // tokens missing: keep the static flame

    var flame = canvas.parentNode.querySelector('.site-footer__flame');
    if (flame) flame.hidden = true;
    canvas.hidden = false;

    var ctx = canvas.getContext('2d');
    var W = (canvas.width = 160);  // 5x the 32x64 CSS box
    var H = (canvas.height = 320);
    var CX = W / 2;
    var BASE = 180;     // emitter: the flame's base, just below the text's centre
    var RISE = 150;     // how far an ember climbs over its life
    var RADIUS = 44;    // width of the first turn of the spiral
    var TILT = 0.6;     // how far the front of a turn dips below the back
    var TURNS = 1.6;    // turns per ember: right, under, left, up
    var SPEED = 0.1;    // animation speed: 1 = original, lower is slower
    var COUNT = 250;
    var JITTER = 1;     // randomness: 0 = smooth spiral, 1 = lively, 2+ = wild
    var embers = [];
    var tick = 0;
    var raf = null;
    var onScreen = false;

    function rand(min, max) { return min + Math.random() * (max - min); }

    function colourAt(t) {
      var p = Math.min(t, 0.999) * (ramp.length - 1);
      var i = Math.floor(p), f = p - i, a = ramp[i], b = ramp[i + 1];
      return [0, 1, 2].map(function (k) { return Math.round(a[k] + (b[k] - a[k]) * f); }).join(', ');
    }

    function Ember() { this.reset(); this.age = Math.floor(rand(0, this.life)); }
    Ember.prototype.reset = function () {
      this.age = 0;
      this.life = rand(70, 110);
      this.phase = rand(-0.15, 0.15);          // tiny jitter so they all head right
      // Each ember gets its own variation on the spiral, scaled by JITTER.
      this.spread = 1 + rand(-0.2, 0.15) * (1 + JITTER);  // wider or tighter spiral
      this.turns = TURNS * (1 + rand(-0.08, 0.08) * JITTER);
      this.rise = RISE * (1 + rand(-0.15, 0.15) * JITTER);
      this.size = rand(6, 12);
      this.alpha = rand(0.05, 0.11);
      this.wobble = rand(0, Math.PI * 2);
      this.dx = 0;                             // random drift, built up per frame
      this.dy = 0;
    };
    Ember.prototype.draw = function () {
      var t = this.age / this.life;
      // Clockwise as seen from above: 0 = back centre (the emitter), then
      // right, front (under), left. The first half turn (right, then down
      // over the bottom) stays at the emitter's height; only after the
      // bottom pass does the ember climb and the spiral tighten.
      var bottom = 0.5 / this.turns;                // t at which it passes the bottom
      var u = Math.max(0, (t - bottom) / (1 - bottom)); // 0 until then, 0..1 to the tip
      var sway = Math.sin(tick / 45) * 0.35 * u;  // the upper flame sways
      var a = this.phase + sway + t * this.turns * Math.PI * 2;
      var r = RADIUS * this.spread * (1 - 0.8 * u);  // tightens as it climbs
      var front = -Math.cos(a);                // 1 at the front (under), -1 at the back
      // Flicker: a damped random walk that grows towards the tip. Scaled by
      // SPEED so the amount of jitter doesn't change with the speed.
      var kick = JITTER * SPEED * (0.5 + 2 * t);
      this.dx = this.dx * (1 - 0.05 * SPEED) + rand(-1, 1) * kick;
      this.dy = this.dy * (1 - 0.05 * SPEED) + rand(-1, 1) * kick;
      var x = CX + Math.sin(a) * r + Math.sin(this.wobble + t * 9) * (3 + 3 * JITTER) + this.dx;
      // +1 puts the start (the back of the first turn) exactly on BASE.
      var y = BASE - Math.pow(u, 1.3) * this.rise + (front + 1) * r * TILT + this.dy;
      var depth = 1 + front * 0.3;
      var radius = Math.max(this.size * (1 - t * 0.75) * depth, 0.5);
      var alpha = this.alpha * Math.min(1, t * 20) * Math.sqrt(1 - t) * depth;

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(' + colourAt(t) + ', ' + alpha.toFixed(3) + ')';
      ctx.fill();

      this.age += SPEED;
      if (this.age >= this.life) this.reset();
    };

    function frame() {
      // Fade the last frame rather than clearing it, so embers leave trails.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, .3)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      if (embers.length < COUNT) embers.push(new Ember());
      for (var i = embers.length; i--; ) embers[i].draw();
      tick += SPEED;
      raf = window.requestAnimationFrame(frame);
    }

    function play() { if (!raf && onScreen && !document.hidden) frame(); }
    function pause() { if (raf) { window.cancelAnimationFrame(raf); raf = null; } }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting;
        onScreen ? play() : pause();
      }).observe(canvas);
    } else {
      onScreen = true;
      play();
    }
    document.addEventListener('visibilitychange', function () {
      document.hidden ? pause() : play();
    });
  });

  /* --- Lightbox ---------------------------------------------------------- */
  guard('lightbox', function () {
    var links = Array.prototype.slice.call(document.querySelectorAll('[data-lightbox]'));
    if (!links.length) return;

    var overlay = null;
    var group = [];
    var index = 0;
    var opener = null;

    function render() {
      var link = group[index];
      overlay.querySelector('img').src = link.getAttribute('href');
      overlay.querySelector('img').alt = (link.querySelector('img') || {}).alt || '';
      var multi = group.length > 1;
      overlay.querySelectorAll('.lightbox__nav').forEach(function (b) { b.hidden = !multi; });
    }

    function close() {
      if (!overlay) return;
      overlay.remove();
      overlay = null;
      document.removeEventListener('keydown', onKey);
      if (opener) opener.focus();
    }

    function step(delta) {
      index = (index + delta + group.length) % group.length;
      render();
    }

    function onKey(e) {
      if (e.key === 'Escape') return close();
      if (e.key === 'ArrowRight') return step(1);
      if (e.key === 'ArrowLeft') return step(-1);
      if (e.key !== 'Tab') return;
      // Focus trap: cycle within the overlay's buttons.
      var focusable = overlay.querySelectorAll('button:not([hidden])');
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function open(link) {
      opener = link;
      var name = link.getAttribute('data-lightbox');
      group = links.filter(function (l) { return l.getAttribute('data-lightbox') === name; });
      index = group.indexOf(link);

      overlay = document.createElement('div');
      overlay.className = 'lightbox';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Image viewer');
      overlay.innerHTML =
        '<button class="lightbox__close" type="button" aria-label="Close">&times;</button>' +
        '<button class="lightbox__nav lightbox__nav--prev" type="button" aria-label="Previous image">&#8249;</button>' +
        '<img src="" alt="">' +
        '<button class="lightbox__nav lightbox__nav--next" type="button" aria-label="Next image">&#8250;</button>';

      overlay.querySelector('.lightbox__close').addEventListener('click', close);
      overlay.querySelector('.lightbox__nav--prev').addEventListener('click', function () { step(-1); });
      overlay.querySelector('.lightbox__nav--next').addEventListener('click', function () { step(1); });
      overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });

      document.body.appendChild(overlay);
      render();
      document.addEventListener('keydown', onKey);
      overlay.querySelector('.lightbox__close').focus();
    }

    links.forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        open(link);
      });
    });
  });

  /* --- Reduced-motion video guard ---------------------------------------- */
  guard('video', function () {
    var clips = document.querySelectorAll('video[autoplay]');
    if (!clips.length) return;
    function apply() {
      clips.forEach(function (v) {
        if (reduceMotion.matches) { v.pause(); v.removeAttribute('autoplay'); v.controls = true; }
      });
    }
    apply();
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', apply);
  });
})();
