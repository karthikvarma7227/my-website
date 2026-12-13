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
  if (calm || y > vh * 1.2) return;
  if (heroImg) heroImg.style.translate = `0 ${y * .35}px`;
  if (drift) { drift.style.translate = `0 ${y * .18}px`; drift.style.opacity = Math.max(0, 1 - y / (vh * .7)); }
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

// Mouse only: photos tilt toward the pointer and show a "View" tag beside it, and buttons lean toward it
if (mouse && !calm) {
  const TILT = '.strip .frame, .photo button, .page-hero figure';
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
