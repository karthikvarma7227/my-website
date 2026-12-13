// Shared by the public pages: footer year, the "develop" photo effect, and content easing in on scroll.
document.getElementById('year').textContent = new Date().getFullYear();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// A photo in <figure class="dither"> shows as a dithered print in the page's --ink color.
// Moving over it "develops" the real photo under a loupe. Without JS the plain <img> stays.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const rgb = color => {
  const c = document.createElement('canvas').getContext('2d');
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  return c.getImageData(0, 0, 1, 1).data;
};

function develop(figure) {
  const img = figure.querySelector('img');
  const focus = +(figure.dataset.focus || .3); // 0 = keep the top of the photo, 1 = the bottom
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', img.alt);
  const ctx = canvas.getContext('2d');
  const ink = rgb(getComputedStyle(figure).getPropertyValue('--ink').trim());
  const paper = rgb(getComputedStyle(document.body).backgroundColor);
  let W, H, dpr, print, src, target = null, pos = null, frame = 0;

  function build() {
    dpr = devicePixelRatio || 1;
    W = canvas.width = Math.round(figure.clientWidth * dpr);
    H = canvas.height = W; // square
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    src = [(img.naturalWidth - side) / 2, (img.naturalHeight - side) * focus, side, side];
    const cell = Math.max(2, Math.round(3 * dpr)); // one dither dot, in device pixels
    const n = Math.ceil(W / cell);
    print = document.createElement('canvas');
    print.width = print.height = n;
    const p = print.getContext('2d', { willReadFrequently: true });
    p.drawImage(img, ...src, 0, 0, n, n);
    const data = p.getImageData(0, 0, n, n), px = data.data;
    const lums = new Float32Array(n * n);
    for (let i = 0; i < lums.length; i++) lums[i] = (.2126 * px[i * 4] + .7152 * px[i * 4 + 1] + .0722 * px[i * 4 + 2]) / 255;
    // Stretch each photo's own tones (2nd–98th percentile) and lift shadows, so backlit faces don't go black
    const sorted = lums.slice().sort();
    const lo = sorted[Math.floor(sorted.length * .02)], hi = sorted[Math.floor(sorted.length * .98)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const lum = Math.min(1, Math.max(0, (lums[y * n + x] - lo) / (hi - lo || 1))) ** .75;
      const c = lum > BAYER[(y & 3) * 4 + (x & 3)] ? ink : paper;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
    p.putImageData(data, 0, 0);
    draw();
  }

  function draw() {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(print, 0, 0, W, H);
    if (!pos) return;
    const r = W * .2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, ...src, 0, 0, W, H);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgb(${ink[0]},${ink[1]},${ink[2]})`;
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();
  }

  // The loupe trails the pointer a little, which feels like moving a real lens
  function tick() {
    frame = 0;
    if (!target) { pos = null; draw(); return; }
    pos = !pos || calm ? { ...target } : { x: pos.x + (target.x - pos.x) * .22, y: pos.y + (target.y - pos.y) * .22 };
    draw();
    if (Math.hypot(target.x - pos.x, target.y - pos.y) > .5) frame = requestAnimationFrame(tick);
  }
  const aim = e => {
    const box = canvas.getBoundingClientRect();
    target = { x: (e.clientX - box.left) * dpr, y: (e.clientY - box.top) * dpr };
    if (!frame) frame = requestAnimationFrame(tick);
  };
  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('pointerdown', aim);
  canvas.addEventListener('pointerleave', () => { target = null; if (!frame) frame = requestAnimationFrame(tick); });

  img.replaceWith(canvas);
  build();
  let lastWidth = figure.clientWidth;
  new ResizeObserver(() => { if (figure.clientWidth !== lastWidth) { lastWidth = figure.clientWidth; build(); } }).observe(figure);
}

document.querySelectorAll('figure.dither').forEach(fig => {
  const img = fig.querySelector('img');
  if (img.complete && img.naturalWidth) develop(fig);
  else img.addEventListener('load', () => develop(fig), { once: true });
});

if ('IntersectionObserver' in window && !calm) {
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    io.unobserve(e.target);
  }), { rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('main section, .list > li').forEach(el => { el.classList.add('reveal'); io.observe(el); });
}
