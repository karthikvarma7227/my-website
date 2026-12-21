// Shared by the public pages: the footer year, the menu bar, and the arrows on photo rows.
// Kept deliberately small: content shows as soon as the page loads, with no scroll-triggered effects.
document.getElementById('year').textContent = new Date().getFullYear();

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Pages that fill a section after loading data mark it data-wait and call this when done
window.siteEnter = el => el.removeAttribute('data-wait');

// Photo rows: previous/next arrows (shown where there's a mouse) move one photo at a time
document.querySelectorAll('.strip').forEach(strip => {
  strip.classList.add('carousel');
  const car = Object.assign(document.createElement('div'), { className: 'car' });
  strip.before(car);
  car.append(strip);
  const button = (cls, label, dir, text) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'arrow ' + cls, textContent: text });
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

// The menu bar stays at the top and gets a dark background once you scroll past the header
const bar = document.querySelector('.bar');
bar.classList.add('fixed');
let ticking = false;
const onScroll = () => {
  ticking = false;
  bar.classList.toggle('solid', scrollY > 60);
};
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
