// Shared by the public pages: footer year, content easing in on scroll, and statements that light up word by word.
document.getElementById('year').textContent = new Date().getFullYear();

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.in').forEach(el => io.observe(el));
} else {
  document.querySelectorAll('.in').forEach(el => el.classList.add('on'));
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
