/* =========================================================
   Соль и Свет — интерактив и скролл-анимации
   Без сторонних библиотек: работает на GitHub Pages «как есть».
   ========================================================= */
(function () {
  'use strict';

  var doc = document.documentElement;
  var body = document.body;

  function init() {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var $ = function (s, c) { return (c || document).querySelector(s); };
    var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
    var clamp = function (v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, v)); };
    var lerp = function (a, b, t) { return a + (b - a) * t; };
    var easeInOut = function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
    var vh = window.innerHeight, vw = window.innerWidth;

    /* ---------- Переключатели из админки (assets/css/theme.css) ---------- */
    var cssFlag = function (name) { return getComputedStyle(doc).getPropertyValue(name).trim() !== 'off'; };
    if (!cssFlag('--fx-motion')) { reduce = true; doc.classList.add('no-motion'); }

    /* ---------- Повторы для бесконечных лент (в HTML каждый текст — один раз) ---------- */
    $$('.marquee__inner').forEach(function (inner) {
      var g = inner.firstElementChild;
      if (g && inner.children.length === 1) { var c = g.cloneNode(true); c.setAttribute('aria-hidden', 'true'); inner.appendChild(c); }
    });
    $$('.reviews__track').forEach(function (tr) {
      if (reduce) return;
      Array.prototype.slice.call(tr.children).forEach(function (c) { var k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); tr.appendChild(k); });
      tr.classList.add('is-looped');
    });

    /* ---------- Буквы заставки ---------- */
    $$('.preloader__brand').forEach(function (brand) {
      var txt = brand.textContent.replace(/\s+/g, ' ').trim();
      brand.textContent = '';
      Array.prototype.forEach.call(txt, function (ch, i) {
        var s = document.createElement('span'); s.textContent = ch; s.style.setProperty('--i', i); brand.appendChild(s);
      });
      brand.classList.add('is-split');
    });

    /* ---------- Год в подвале ---------- */
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

    /* ---------- Разбивка текста на слова ---------- */
    function splitWords(el) {
      if (el.getAttribute('data-split-done')) return;
      el.setAttribute('data-split-done', '1');
      var i = 0;
      (function walk(node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (child) {
          if (child.nodeType === 3) {
            var parts = child.textContent.split(/([ \t\n\r]+)/);
            var frag = document.createDocumentFragment();
            parts.forEach(function (p) {
              if (!p) return;
              if (/^[ \t\n\r]+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
              var w = document.createElement('span'); w.className = 'w';
              var inner = document.createElement('span'); inner.className = 'wi';
              inner.textContent = p; inner.style.setProperty('--wi', i++);
              w.appendChild(inner); frag.appendChild(w);
            });
            child.parentNode.replaceChild(frag, child);
          } else if (child.nodeType === 1 && child.tagName !== 'BR') {
            walk(child);
          }
        });
      })(el);
    }

    /* ---------- Задержки для групп ---------- */
    $$('[data-stagger]').forEach(function (group) {
      var step = parseFloat(group.getAttribute('data-stagger')) || .08;
      Array.prototype.slice.call(group.children).forEach(function (c, i) {
        if (!c.style.getPropertyValue('--d')) c.style.setProperty('--d', (i * step).toFixed(2) + 's');
      });
    });

    /* ---------- Появление при прокрутке ---------- */
    /* Элементы с clip-path полностью «невидимы» для IntersectionObserver,
       поэтому для них наблюдаем за родителем. */
    var revealTargets = new Map();
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        (revealTargets.get(e.target) || []).forEach(function (el) { el.classList.add('is-in'); });
        revealIO.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });
    $$('[data-reveal]').forEach(function (el) {
      var type = el.getAttribute('data-reveal');
      if (type === 'words') splitWords(el);
      var watch = type === 'clip' ? (el.parentElement || el) : el;
      if (!revealTargets.has(watch)) revealTargets.set(watch, []);
      revealTargets.get(watch).push(el);
      revealIO.observe(watch);
    });

    /* ---------- Прелоадер ---------- */
    var pre = $('.preloader');
    var loadedDone = false;
    function finishLoad() { if (loadedDone) return; loadedDone = true; body.classList.add('is-loaded'); }
    if (pre) {
      var seen = false;
      try { seen = sessionStorage.getItem('ss-intro') === '1'; sessionStorage.setItem('ss-intro', '1'); } catch (e) { /* приватный режим */ }
      if (seen || reduce || !cssFlag('--fx-preloader') || getComputedStyle(pre).display === 'none') {
        pre.parentNode.removeChild(pre); finishLoad();
      } else {
        var bar = $('.preloader__bar', pre), num = $('.preloader__num', pre);
        var t0 = performance.now(), dur = 1500;
        var tick = function (t) {
          var p = clamp((t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
          if (bar) bar.style.setProperty('--pl', e.toFixed(3));
          if (num) num.textContent = String(Math.round(e * 100)).padStart(3, '0');
          if (p < 1) { requestAnimationFrame(tick); return; }
          pre.classList.add('is-done');
          setTimeout(finishLoad, 300);
          setTimeout(function () { if (pre.parentNode) pre.parentNode.removeChild(pre); }, 1500);
        };
        requestAnimationFrame(tick);
      }
    } else {
      finishLoad();
    }

    /* ---------- Меню ---------- */
    var burger = $('.burger');
    function setMenu(open) {
      body.classList.toggle('menu-open', open);
      if (burger) burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (burger) burger.addEventListener('click', function () { setMenu(!body.classList.contains('menu-open')); });
    $$('.mobile-menu a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

    /* ---------- Кнопка связи ---------- */
    var fab = $('.fab'), fabToggle = fab && $('.fab__toggle', fab);
    if (fabToggle) {
      fabToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = !fab.classList.contains('is-open');
        fab.classList.toggle('is-open', open);
        fabToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      document.addEventListener('click', function (e) {
        if (!fab.contains(e.target)) { fab.classList.remove('is-open'); fabToggle.setAttribute('aria-expanded', 'false'); }
      });
    }

    /* ---------- Элементы, завязанные на скролл ---------- */
    var header = $('.header');
    var progress = $('.progress');
    var badge = $('.badge');
    var parallaxEls = $$('[data-parallax]').map(function (el) {
      return { el: el, s: parseFloat(el.getAttribute('data-parallax')) || .1, wrap: el.parentElement };
    });
    var moveXEls = $$('[data-move-x]').map(function (el) {
      return { el: el, s: parseFloat(el.getAttribute('data-move-x')) || .2, wrap: el.parentElement };
    });
    var scrubs = $$('[data-scrub]').map(function (el) { splitWords(el); return { el: el, words: $$('.w', el) }; });
    var cards = $$('.stack-card'), cardTops = [];
    var rz = $('.rz');
    var hs = $('.hscroll'), track = hs && $('.hscroll__track', hs), hsBar = hs && $('.hscroll__bar span', hs);
    var hsImgs = hs ? $$('.hcard img', hs) : [];
    var hsDist = 0, hsOn = false;
    var steps = $('[data-steps]'), stepEls = steps ? $$('.step', steps) : [];
    var cta = $('.cta'), sun = cta && $('.cta__sun', cta);

    if (reduce && rz) { rz.style.setProperty('--e', 1); rz.style.setProperty('--t', 1); }

    function layoutHS() {
      if (!hs) return;
      hsOn = vw > 860 && !reduce;
      hs.classList.toggle('is-pinned', hsOn);
      if (!hsOn) {
        hs.style.height = ''; track.style.transform = '';
        hsImgs.forEach(function (i) { i.style.transform = ''; });
        return;
      }
      hsDist = Math.max(0, track.scrollWidth - vw);
      hs.style.height = (hsDist + vh) + 'px';
    }
    function cacheStack() { cardTops = cards.map(function (c) { return parseFloat(getComputedStyle(c).top) || 0; }); }

    var lastY = window.scrollY;
    var scrollDir = 1, velocity = 0, prevY = window.scrollY;

    function onScroll(y) {
      /* шапка */
      if (header) {
        header.classList.toggle('is-scrolled', y > 30);
        if (!body.classList.contains('menu-open')) {
          if (y > lastY + 4 && y > 320) header.classList.add('is-hidden');
          else if (y < lastY - 4 || y < 320) header.classList.remove('is-hidden');
        }
      }
      lastY = y;

      /* прогресс */
      if (progress) {
        var max = doc.scrollHeight - vh;
        progress.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max) : 0).toFixed(4) + ')';
      }
      if (fab) fab.classList.toggle('is-visible', y > vh * .6);
      if (badge && !reduce) badge.style.setProperty('--rot', (y * .12).toFixed(1) + 'deg');
      if (reduce) return;

      /* параллакс */
      parallaxEls.forEach(function (p) {
        var r = p.wrap.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        var c = r.top + r.height / 2 - vh / 2;
        p.el.style.transform = 'translate3d(0,' + (-c * p.s).toFixed(1) + 'px,0)';
      });
      moveXEls.forEach(function (m) {
        var r = m.wrap.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        var c = r.top + r.height / 2 - vh / 2;
        m.el.style.transform = 'translate3d(' + (c * m.s).toFixed(1) + 'px,0,0)';
      });

      /* слова манифеста */
      scrubs.forEach(function (s) {
        var r = s.el.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) return;
        var p = clamp((vh * .82 - r.top) / (r.height + vh * .25));
        var n = s.words.length;
        s.words.forEach(function (w, i) {
          var o = clamp(p * n * 1.15 - i);
          w.style.opacity = (.14 + o * .86).toFixed(3);
        });
      });

      /* стопка карточек */
      if (vw > 900) {
        cards.forEach(function (c, i) {
          var next = cards[i + 1];
          if (!next) return;
          var rn = next.getBoundingClientRect();
          var p = clamp((vh - rn.top) / (vh - (cardTops[i + 1] || 0)));
          c.style.setProperty('--p', p.toFixed(3));
        });
      }

      /* раскрытие кадра */
      if (rz) {
        var rr = rz.getBoundingClientRect();
        if (rr.bottom > -50 && rr.top < vh + 50) {
          var total = rr.height - vh;
          var pr = total > 0 ? clamp(-rr.top / total) : 1;
          rz.style.setProperty('--p', pr.toFixed(4));
          rz.style.setProperty('--e', easeInOut(clamp(pr / .62)).toFixed(4));
          rz.style.setProperty('--t', clamp((pr - .58) / .24).toFixed(4));
          rz.classList.toggle('is-dark', pr > .5);
        }
      }

      /* горизонтальная галерея */
      if (hsOn) {
        var hr = hs.getBoundingClientRect();
        if (hr.bottom > 0 && hr.top < vh) {
          var hp = clamp(-hr.top / (hr.height - vh));
          track.style.transform = 'translate3d(' + (-hp * hsDist).toFixed(1) + 'px,0,0)';
          if (hsBar) hsBar.style.transform = 'scaleX(' + hp.toFixed(4) + ')';
          hsImgs.forEach(function (img) {
            var ir = img.parentElement.getBoundingClientRect();
            var c = (ir.left + ir.width / 2 - vw / 2) / vw;
            img.style.transform = 'translate3d(' + (c * -9).toFixed(2) + '%,0,0) scale(1.2)';
          });
        }
      }

      /* шаги */
      if (steps) {
        var sr = steps.getBoundingClientRect();
        if (sr.bottom > 0 && sr.top < vh) {
          steps.style.setProperty('--sp', clamp((vh * .6 - sr.top) / sr.height).toFixed(4));
          stepEls.forEach(function (s) { s.classList.toggle('is-active', s.getBoundingClientRect().top < vh * .6); });
        }
      }

      /* солнце в финале */
      if (sun) {
        var cr = cta.getBoundingClientRect();
        if (cr.bottom > 0 && cr.top < vh) {
          var cp = clamp((vh - cr.top) / (vh + cr.height));
          sun.style.transform = 'translate3d(-50%,' + ((1 - cp) * 260 - 80).toFixed(1) + 'px,0)';
        }
      }
    }

    /* ---------- Бегущие строки ---------- */
    var marquees = $$('[data-marquee]').map(function (el) {
      return { el: el, inner: $('.marquee__inner', el), x: 0, half: 0, visible: true, dir: el.getAttribute('data-marquee') === 'right' ? 1 : -1 };
    });
    function layoutMarquee() {
      marquees.forEach(function (m) { var g = m.inner && m.inner.firstElementChild; m.half = g ? g.offsetWidth : 0; });
    }
    if ('IntersectionObserver' in window && marquees.length) {
      var mio = new IntersectionObserver(function (es) {
        es.forEach(function (e) { marquees.forEach(function (m) { if (m.el === e.target) m.visible = e.isIntersecting; }); });
      });
      marquees.forEach(function (m) { mio.observe(m.el); });
    }
    function tickMarquee() {
      marquees.forEach(function (m) {
        if (!m.visible || !m.half) return;
        var speed = .55 + Math.min(Math.abs(velocity) * .4, 16);
        m.x += speed * m.dir * scrollDir;
        if (m.x <= -m.half) m.x += m.half;
        else if (m.x > 0) m.x -= m.half;
        m.inner.style.transform = 'translate3d(' + m.x.toFixed(2) + 'px,0,0)';
      });
    }

    /* ---------- Курсор ---------- */
    var cur = null, curLabel = null, mx = -100, my = -100, cx = -100, cy = -100;
    if (finePointer && !reduce && cssFlag('--fx-cursor')) {
      cur = document.createElement('div');
      cur.className = 'cursor';
      cur.setAttribute('aria-hidden', 'true');
      cur.innerHTML = '<span class="cursor__label"></span>';
      body.appendChild(cur);
      curLabel = cur.firstChild;
      window.addEventListener('pointermove', function (e) {
        mx = e.clientX; my = e.clientY;
        if (!cur.classList.contains('is-on')) { cx = mx; cy = my; cur.classList.add('is-on'); }
      }, { passive: true });
      document.addEventListener('pointerleave', function () { cur.classList.remove('is-on'); });
      document.addEventListener('pointerover', function (e) {
        var t = e.target.closest ? e.target.closest('[data-cursor], a, button, summary') : null;
        cur.classList.remove('is-link', 'is-view');
        if (!t) return;
        if (t.getAttribute('data-cursor')) { cur.classList.add('is-view'); curLabel.textContent = t.getAttribute('data-cursor'); }
        else cur.classList.add('is-link');
      });
    }

    /* ---------- Магнитные кнопки ---------- */
    if (finePointer && !reduce) {
      $$('[data-magnetic]').forEach(function (el) {
        el.addEventListener('pointermove', function (e) {
          var r = el.getBoundingClientRect();
          var x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
          el.style.transform = 'translate(' + (x * .22).toFixed(1) + 'px,' + (y * .32).toFixed(1) + 'px)';
        });
        el.addEventListener('pointerleave', function () { el.style.transform = ''; });
      });
    }

    /* ---------- Счётчики ---------- */
    var counters = $$('[data-count]');
    if (counters.length) {
      var fmt = function (v, dec) { return v.toLocaleString('ru-RU', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
      var countIO = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          countIO.unobserve(e.target);
          var el = e.target, raw = el.getAttribute('data-count'), to = parseFloat(raw);
          var dec = (raw.split('.')[1] || '').length, start = performance.now(), dur = 1900;
          var step = function (t) {
            var p = clamp((t - start) / dur), k = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
            el.textContent = fmt(to * k, dec);
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      }, { threshold: .5 });
      counters.forEach(function (el) {
        if (reduce) return;
        if (el.getBoundingClientRect().top > vh) el.textContent = '0';
        countIO.observe(el);
      });
    }

    /* ---------- Слайды в карточках ---------- */
    $$('[data-slides]').forEach(function (box) {
      var imgs = $$('img', box), dots = $$('.slides__dots i', box);
      if (imgs.length < 2 || reduce) return;
      var i = 0, timer = null;
      var show = function (n) {
        imgs[i].classList.remove('is-active');
        if (dots[i]) { dots[i].classList.remove('is-active'); dots[i].classList.add('is-done'); }
        i = (n + imgs.length) % imgs.length;
        if (i === 0) dots.forEach(function (d) { d.classList.remove('is-done'); });
        imgs[i].classList.add('is-active');
        if (dots[i]) { dots[i].classList.remove('is-active'); void dots[i].offsetWidth; dots[i].classList.add('is-active'); }
      };
      var sio = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { if (!timer) timer = setInterval(function () { show(i + 1); }, 3400); }
          else { clearInterval(timer); timer = null; }
        });
      }, { threshold: .3 });
      sio.observe(box);
    });

    /* ---------- FAQ: плавное раскрытие ---------- */
    $$('.faq details').forEach(function (d) {
      var s = $('summary', d), a = $('.faq__a', d);
      if (!s || !a || reduce || !a.animate) return;
      s.addEventListener('click', function (e) {
        e.preventDefault();
        if (d.open) {
          var h = a.offsetHeight;
          a.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.65,0,.35,1)' })
            .onfinish = function () { d.open = false; };
        } else {
          d.open = true;
          var h2 = a.offsetHeight;
          a.animate([{ height: '0px', opacity: 0 }, { height: h2 + 'px', opacity: 1 }], { duration: 600, easing: 'cubic-bezier(.16,1,.3,1)' });
        }
      });
    });

    /* ---------- Лайтбокс ---------- */
    var lbLinks = $$('[data-lb]');
    if (lbLinks.length) {
      var svgX = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      var svgL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
      var svgR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
      var lb = document.createElement('div');
      lb.className = 'lb';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.setAttribute('aria-label', 'Просмотр фотографий');
      lb.innerHTML = '<img class="lb__img" alt=""><p class="lb__cap"></p>' +
        '<button class="lb__btn lb__close" type="button" aria-label="Закрыть">' + svgX + '</button>' +
        '<button class="lb__btn lb__prev" type="button" aria-label="Предыдущее фото">' + svgL + '</button>' +
        '<button class="lb__btn lb__next" type="button" aria-label="Следующее фото">' + svgR + '</button>';
      body.appendChild(lb);
      var lbImg = $('.lb__img', lb), lbCap = $('.lb__cap', lb);
      var group = [], idx = 0, lastFocus = null;
      var render = function () {
        var a = group[idx], src = a.getAttribute('href'), im = a.querySelector('img');
        lbImg.style.opacity = 0;
        var pic = new Image();
        pic.onload = function () { lbImg.src = src; lbImg.alt = im ? im.alt : ''; lbImg.style.opacity = 1; };
        pic.src = src;
        lbCap.textContent = (idx + 1) + ' / ' + group.length + (a.getAttribute('data-caption') ? ' — ' + a.getAttribute('data-caption') : '');
      };
      var openLb = function (a) {
        var g = a.getAttribute('data-lb');
        group = lbLinks.filter(function (x) { return x.getAttribute('data-lb') === g; });
        idx = Math.max(0, group.indexOf(a));
        lastFocus = document.activeElement;
        render();
        lb.classList.add('is-open');
        body.style.overflow = 'hidden';
        $('.lb__close', lb).focus();
      };
      var closeLb = function () { lb.classList.remove('is-open'); body.style.overflow = ''; if (lastFocus) lastFocus.focus(); };
      var go = function (d) { idx = (idx + d + group.length) % group.length; render(); };
      lbLinks.forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); openLb(a); }); });
      $$('[data-lb-open]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          var g = lbLinks.filter(function (x) { return x.getAttribute('data-lb') === btn.getAttribute('data-lb-open'); });
          var k = parseInt(btn.getAttribute('data-lb-index') || '0', 10);
          if (g[k] || g[0]) openLb(g[k] || g[0]);
        });
      });
      lb.addEventListener('click', function (e) { if (e.target === lb) closeLb(); });
      $('.lb__close', lb).addEventListener('click', closeLb);
      $('.lb__prev', lb).addEventListener('click', function () { go(-1); });
      $('.lb__next', lb).addEventListener('click', function () { go(1); });
      document.addEventListener('keydown', function (e) {
        if (!lb.classList.contains('is-open')) return;
        if (e.key === 'Escape') closeLb();
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === 'ArrowRight') go(1);
      });
      var tx = 0;
      lb.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
      lb.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); });
    }

    /* ---------- Оглавление гида ---------- */
    var tocLinks = $$('.toc a');
    if (tocLinks.length) {
      var tio = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          tocLinks.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id); });
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      tocLinks.forEach(function (a) { var s = document.getElementById(a.getAttribute('href').slice(1)); if (s) tio.observe(s); });
    }

    /* ---------- Цикл кадров ---------- */
    var needs = true;
    function layout() {
      vh = window.innerHeight; vw = window.innerWidth;
      layoutHS(); cacheStack(); layoutMarquee();
      needs = true;
    }
    layout();
    window.addEventListener('resize', layout);
    window.addEventListener('load', layout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);

    var lastRendered = -1;
    (function frame() {
      var y = window.scrollY;
      var d = y - prevY; prevY = y;
      if (d > .5) scrollDir = 1; else if (d < -.5) scrollDir = -1;
      velocity = lerp(velocity, d, .12);
      if (needs || y !== lastRendered) { onScroll(y); lastRendered = y; needs = false; }
      if (!reduce) tickMarquee();
      if (cur) {
        cx = lerp(cx, mx, .2); cy = lerp(cy, my, .2);
        cur.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      }
      requestAnimationFrame(frame);
    })();
  }

  try {
    init();
    window.__siteReady = true;
  } catch (err) {
    /* Если что-то пошло не так — показываем контент без анимаций */
    doc.classList.remove('js');
    body.classList.add('is-loaded');
    var p = document.querySelector('.preloader');
    if (p && p.parentNode) p.parentNode.removeChild(p);
    window.__siteReady = true;
    if (window.console) console.error(err);
  }
})();
