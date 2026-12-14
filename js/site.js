// Shared by the public pages: footer year, the pinned menu, content easing in on scroll,
// statements that light up word by word, and the motion/hover effects.
document.getElementById('year').textContent = new Date().getFullYear();

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;


// Big titles build letter by letter; screen readers still get the plain title
if (!calm) document.querySelectorAll('.hero h1, .page-hero h1').forEach(h1 => {
  const lines = h1.children.length ? [...h1.children] : [h1];
  h1.setAttribute('aria-label', lines.map(l => l.textContent.trim()).join(' '));
  let n = 0;
  const step = Math.min(.035, .5 / Math.max(1, h1.textContent.replace(/\s/g, '').length)); // every letter starts within half a second
  lines.forEach(line => {
    line.classList.remove('rise', 'd1', 'd2');
    const words = line.textContent.trim().split(/\s+/).map(w => {
      const word = Object.assign(document.createElement('span'), { className: 'word' });
      word.setAttribute('aria-hidden', 'true');
      word.append(...[...w].map(ch => {
        const c = Object.assign(document.createElement('span'), { className: 'c', textContent: ch });
        c.style.setProperty('--d', (.05 + n++ * step).toFixed(3) + 's');
        return c;
      }));
      return word;
    });
    line.replaceChildren(...words.flatMap((w, i) => i ? [' ', w] : [w]));
  });
});

// Once an entrance animation ends, drop it so hover effects can move the element
document.querySelectorAll('.rise').forEach(el => el.addEventListener('animationend', e => {
  if (e.target === el) el.classList.remove('rise', 'd1', 'd2');
}));

// Content eases in as it scrolls into view: lists one item after another, numbers counting up from 0
// (keeping their "~", "+", "%" or "yrs"). Pages that fill a section after loading mark it data-wait and call siteEnter(section).
const io = 'IntersectionObserver' in window && new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target);
  e.target.count ? e.target.count() : e.target.classList.add('on');
}), { rootMargin: '0px 0px -8% 0px' });

function enter(scope) {
  const all = sel => [...(scope.matches && scope.matches(sel) ? [scope] : []), ...scope.querySelectorAll(sel)].filter(el => !el.closest('[data-wait]'));
  all('.jobs.in, .numbers.in, .strip.in').forEach(list => {
    list.classList.add('stag');
    [...list.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
  });
  all('.numbers strong').forEach(el => {
    const m = el.textContent.match(/^(\D*)(\d+)(.*)$/);
    if (!m || calm || !io) return;
    const [, pre, to, post] = m;
    el.textContent = pre + '0' + post;
    el.count = () => {
      const t0 = performance.now();
      const step = now => {
        const p = Math.min(1, (now - t0) / 1400);
        el.textContent = pre + Math.round(to * (1 - (1 - p) ** 3)) + post;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    io.observe(el);
  });
  all('.in').forEach(el => io ? io.observe(el) : el.classList.add('on'));
}
window.siteEnter = el => { el.removeAttribute('data-wait'); enter(el); };
enter(document);

const lights = []; // run once per frame by the scroll handler below
document.querySelectorAll('.statement').forEach(st => {
  const text = st.textContent.trim().split(/\s+/);
  st.replaceChildren(...text.flatMap((w, i) => {
    const s = Object.assign(document.createElement('span'), { className: 'w', textContent: w });
    return i ? [' ', s] : [s];
  }));
  const words = st.querySelectorAll('.w');
  const light = () => {
    const r = st.getBoundingClientRect(), vh = innerHeight;
    const p = Math.min(1, Math.max(0, (vh * .85 - r.top) / (r.height + vh * .35)));
    words.forEach((w, i) => w.classList.toggle('lit', i < p * words.length));
  };
  lights.push(light);
  light();
});

// The big title on a photo blows away as dust while you scroll off it, and comes back when you scroll up.
// The real heading stays for screen readers; the dust is drawn from its letters (the .c spans made above).
const dustTitle = !calm && document.querySelector('.hero h1');
let dust = null;
if (dustTitle && dustTitle.querySelector('.c')) {
  const hero = dustTitle.closest('.hero');
  const cv = Object.assign(document.createElement('canvas'), { id: 'dust' });
  cv.setAttribute('aria-hidden', 'true');
  hero.append(cv);
  const ctx = cv.getContext('2d');
  let parts = null, dpr = 1, y0 = 0, dot = 2;
  const sample = y => {
    const box = hero.getBoundingClientRect(), t = dustTitle.getBoundingClientRect();
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = box.width * dpr; cv.height = box.height * dpr;
    const cs = getComputedStyle(dustTitle), size = parseFloat(cs.fontSize);
    const off = document.createElement('canvas').getContext('2d');
    off.canvas.width = cv.width; off.canvas.height = cv.height;
    off.scale(dpr, dpr);
    off.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    off.fillStyle = '#fff';
    const m = off.measureText('Kg'), asc = m.fontBoundingBoxAscent || size * .8, desc = m.fontBoundingBoxDescent || size * .2;
    for (const c of dustTitle.querySelectorAll('.c')) {
      const r = c.getBoundingClientRect();
      off.fillText(c.textContent, r.left - box.left, r.top - box.top + (r.height - asc - desc) / 2 + asc);
    }
    // Read only the title's area, one pixel in every `step`
    const bx = Math.max(0, Math.floor((t.left - box.left - size * .2) * dpr)), by = Math.max(0, Math.floor((t.top - box.top - size * .3) * dpr));
    const bw = Math.min(cv.width - bx, Math.ceil((t.width + size * .4) * dpr)), bh = Math.min(cv.height - by, Math.ceil((t.height + size * .6) * dpr));
    const step = Math.round(Math.max(2, size / 40) * dpr), px = off.getImageData(bx, by, bw, bh).data;
    dot = step / dpr;
    parts = [];
    for (let yy = 0; yy < bh; yy += step) for (let xx = 0; xx < bw; xx += step) {
      if (px[(yy * bw + xx) * 4 + 3] < 128) continue;
      const x = (bx + xx) / dpr;
      parts.push({ x, y: (by + yy) / dpr, d: x / (box.width || 1) * .45 + Math.random() * .1,
        vx: 60 + Math.random() * 160, vy: -(40 + Math.random() * 120), ph: Math.random() * 6 });
    }
    y0 = y;
  };
  addEventListener('resize', () => { parts = null; });
  // Measure the letters ahead of time, once they've landed, so the first scroll doesn't stutter on phones
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { if (!parts && scrollY < 1) sample(0); }), 1500);
  dust = (y, vh) => {
    const p = Math.min(1, Math.max(0, y / (vh * .8)));
    if (!p || p === 1) { // fully there, or fully blown away
      dustTitle.style.opacity = p ? 0 : '';
      if (parts) ctx.clearRect(0, 0, cv.width, cv.height);
      return;
    }
    if (!parts) sample(y);
    dustTitle.style.opacity = Math.max(0, 1 - p * 6);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width / dpr, cv.height / dpr);
    ctx.fillStyle = '#fff';
    const shift = (y - y0) * .18, show = Math.min(1, p * 6); // the title's own drift, and the hand-over from heading to dust
    for (const q of parts) {
      const t = Math.min(1, Math.max(0, (p - q.d) / .45)), a = (1 - t) * show;
      if (a < .02) continue;
      ctx.globalAlpha = a;
      ctx.fillRect(q.x + q.vx * t * t + Math.sin(t * 5 + q.ph) * 8 * t, q.y + shift + q.vy * t * t, dot, dot);
    }
    ctx.globalAlpha = 1;
  };
}

// Photo rows become a carousel: frosted-glass arrows (shown where there's a mouse) move one photo at a time
document.querySelectorAll('.strip').forEach(strip => {
  strip.classList.add('carousel');
  const car = Object.assign(document.createElement('div'), { className: 'car' });
  strip.before(car);
  car.append(strip);
  const button = (cls, label, dir, text) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'glass ' + cls, textContent: text });
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => {
      const f = strip.querySelector('figure');
      const by = f ? f.getBoundingClientRect().width + (parseFloat(getComputedStyle(strip).columnGap) || 0) : strip.clientWidth;
      strip.scrollBy({ left: dir * by, behavior: calm ? 'auto' : 'smooth' });
    });
    car.append(b);
    return b;
  };
  const prev = button('car-prev', 'Previous photos', -1, '‹'), next = button('car-next', 'Next photos', 1, '›');
  const update = () => {
    prev.disabled = strip.scrollLeft < 4;
    next.disabled = strip.scrollLeft > strip.scrollWidth - strip.clientWidth - 4;
  };
  strip.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  new MutationObserver(update).observe(strip, { childList: true }); // Home fills the row after loading nps.json
  update();
});

// Pinned menu (dark glass after the top, hidden while scrolling down) and scroll drift on the top photo/title
const bar = document.querySelector('.bar');
const heroImg = document.querySelector('.hero > img');
const drift = document.querySelector('.hero .txt, .page-hero .wrap');
// Big photo sections that grow to full width as you scroll through them (CSS reads --s, 0 to 1)
const features = calm ? [] : [...document.querySelectorAll('.feature')];
bar.classList.add('fixed');
let lastY = scrollY, ticking = false;
const onScroll = () => {
  ticking = false;
  const y = scrollY, vh = innerHeight;
  bar.classList.toggle('solid', y > 60);
  bar.classList.toggle('away', y > vh * .6 && y > lastY);
  lastY = y;
  features.forEach(f => {
    const r = f.getBoundingClientRect();
    f.style.setProperty('--s', Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - vh))).toFixed(3));
  });
  lights.forEach(f => f());
  if (dust && y < vh * 1.6) dust(y, vh);
  if (calm || y > vh * 1.2) return;
  if (heroImg) heroImg.style.translate = `0 ${y * .35}px`;
  if (drift) { drift.style.translate = `0 ${y * .18}px`; drift.style.opacity = Math.max(0, 1 - y / (vh * .7)); }
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

// Mouse only: photos tilt toward the pointer and show a "View" tag beside it, and buttons lean toward it
if (mouse && !calm) {
  const TILT = '.strip .frame, .photo button';
  let tilted = null, pulled = null;
  const tag = Object.assign(document.createElement('div'), { className: 'view-tag', textContent: 'View' });
  tag.setAttribute('aria-hidden', 'true');
  document.body.append(tag);
  document.addEventListener('pointerleave', () => tag.classList.remove('on'));

  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    tag.style.translate = `${e.clientX}px ${e.clientY}px`;
    tag.classList.toggle('on', !!e.target.closest('.strip .frame, .photo button'));

    const t = e.target.closest(TILT);
    if (tilted && tilted !== t) tilted.style.transform = '';
    tilted = t;
    if (t) {
      const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      t.style.transform = `perspective(900px) rotateX(${(.5 - y) * 8}deg) rotateY(${(x - .5) * 10}deg) scale(1.02)`;
      t.style.setProperty('--mx', x * 100 + '%');
      t.style.setProperty('--my', y * 100 + '%');
    }

    const p = e.target.closest('.pill');
    if (pulled && pulled !== p) pulled.style.translate = '';
    pulled = p;
    if (p) {
      const r = p.getBoundingClientRect();
      p.style.translate = `${(e.clientX - r.left - r.width / 2) * .25}px ${(e.clientY - r.top - r.height / 2) * .35}px`;
    }
  });
}
