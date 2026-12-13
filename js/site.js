// Shared by the public pages: footer year, the pinned menu, content easing in on scroll,
// statements that light up word by word, and the motion/hover effects.
document.getElementById('year').textContent = new Date().getFullYear();

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

// Lists come in one item after another
document.querySelectorAll('.jobs.in, .numbers.in, .strip.in').forEach(list => {
  list.classList.add('stag');
  [...list.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
});

// Big titles build letter by letter; screen readers still get the plain title
if (!calm) document.querySelectorAll('.hero h1, .page-hero h1').forEach(h1 => {
  const lines = h1.children.length ? [...h1.children] : [h1];
  h1.setAttribute('aria-label', lines.map(l => l.textContent.trim()).join(' '));
  let n = 0;
  lines.forEach(line => {
    line.classList.remove('rise', 'd1', 'd2');
    const words = line.textContent.trim().split(/\s+/).map(w => {
      const word = Object.assign(document.createElement('span'), { className: 'word' });
      word.setAttribute('aria-hidden', 'true');
      word.append(...[...w].map(ch => {
        const c = Object.assign(document.createElement('span'), { className: 'c', textContent: ch });
        c.style.setProperty('--d', (0.1 + n++ * 0.04) + 's');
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

// Impact numbers count up from 0, keeping their "~", "+", "%" or "yrs"
const counters = [...document.querySelectorAll('.numbers strong')].map(el => {
  const m = el.textContent.match(/^(\D*)(\d+)(.*)$/);
  return m && !calm ? { el, pre: m[1], to: +m[2], post: m[3] } : null;
}).filter(Boolean);
counters.forEach(c => { c.el.textContent = c.pre + '0' + c.post; });
const count = c => {
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / 1400);
    c.el.textContent = c.pre + Math.round(c.to * (1 - (1 - p) ** 3)) + c.post;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const c = counters.find(c => c.el === e.target);
    c ? count(c) : e.target.classList.add('on');
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.in').forEach(el => io.observe(el));
  counters.forEach(c => io.observe(c.el));
} else {
  document.querySelectorAll('.in').forEach(el => el.classList.add('on'));
  counters.forEach(c => { c.el.textContent = c.pre + c.to + c.post; });
}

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
  addEventListener('scroll', light, { passive: true });
  light();
});

// Pinned menu (dark glass after the top, hidden while scrolling down) and scroll drift on the top photo/title
const bar = document.querySelector('.bar');
const heroImg = document.querySelector('.hero > img');
const drift = document.querySelector('.hero .txt, .page-hero .wrap');
bar.classList.add('fixed');
let lastY = scrollY, ticking = false;
const onScroll = () => {
  ticking = false;
  const y = scrollY, vh = innerHeight;
  bar.classList.toggle('solid', y > 60);
  bar.classList.toggle('away', y > vh * .6 && y > lastY);
  lastY = y;
  if (calm || y > vh * 1.2) return;
  if (heroImg) heroImg.style.translate = `0 ${y * .35}px`;
  if (drift) { drift.style.translate = `0 ${y * .18}px`; drift.style.opacity = Math.max(0, 1 - y / (vh * .7)); }
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

// Mouse only: photos tilt toward the pointer, buttons lean toward it, and a circle follows it
if (mouse && !calm) {
  const TILT = '.strip .frame, .photo button, .page-hero figure';
  let tilted = null, pulled = null;
  const cursor = Object.assign(document.createElement('div'), { className: 'cursor gone' });
  cursor.setAttribute('aria-hidden', 'true');
  document.body.append(cursor);
  let cx = 0, cy = 0, tx = 0, ty = 0;
  (function follow() {
    cx += (tx - cx) * .2; cy += (ty - cy) * .2;
    cursor.style.translate = `${cx}px ${cy}px`;
    requestAnimationFrame(follow);
  })();
  document.addEventListener('pointerleave', () => cursor.classList.add('gone'));

  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    tx = e.clientX; ty = e.clientY;
    cursor.classList.remove('gone');
    cursor.classList.toggle('big', !!e.target.closest('a, button, select, input, label, [role="button"]'));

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
