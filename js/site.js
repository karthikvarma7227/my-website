// Shared by the public pages: footer year, and fading content in as it scrolls into view.
document.getElementById('year').textContent = new Date().getFullYear();

if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    io.unobserve(e.target);
    setTimeout(() => { e.target.style.transitionDelay = ''; }, 1000); // so hover effects aren't delayed later
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('main section > h2, main .card, .timeline > li, main .tags').forEach(el => {
    // Cards in the same row arrive one after another
    el.style.transitionDelay = (Array.prototype.indexOf.call(el.parentElement.children, el) % 4) * 90 + 'ms';
    el.classList.add('reveal');
    io.observe(el);
  });
}
