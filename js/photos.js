// Shared by the NPS and photography pages (after js/nps-model.js): loads posts.json and renders photo cards and the lightbox.
async function loadPosts() {
  const res = await fetch('posts.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('posts.json: ' + res.status);
  return res.json();
}

function formatDate(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function metaText(post) {
  return [post.location && '📍 ' + post.location, post.date && formatDate(post.date)].filter(Boolean).join('  ·  ');
}

function photoCard(post, onOpen) {
  const fig = document.createElement('figure');
  fig.className = 'photo';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open photo: ' + (post.caption || 'untitled'));
  const img = document.createElement('img');
  img.alt = post.caption || 'Photo';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.fetchPriority = 'low';
  NPSModel.useSmall(img, post.image); // the grid gets the display copy; the viewer opens the original
  btn.append(img);
  btn.addEventListener('click', () => onOpen(post));
  const cap = document.createElement('figcaption');
  if (post.caption) {
    const p = document.createElement('p');
    p.className = 'cap';
    p.textContent = post.caption;
    cap.append(p);
  }
  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent = metaText(post);
  cap.append(meta);
  fig.append(btn, cap);
  return fig;
}

// The photo viewer. open(list, start) shows list[start]; with more than one photo you can move through them with
// the arrow buttons, the keyboard's arrow keys or a swipe. open(post) still works for a single photo.
function setupLightbox() {
  const dlg = document.getElementById('lightbox');
  const img = dlg.querySelector('img');
  const make = (cls, label, text) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'nav ' + cls, textContent: text });
    b.setAttribute('aria-label', label); // the ariaLabel property is missing in older Firefox
    return b;
  };
  const prev = make('prev', 'Previous photo', '‹'), next = make('next', 'Next photo', '›');
  const count = Object.assign(document.createElement('p'), { className: 'count' });
  count.setAttribute('aria-live', 'polite');
  dlg.append(prev, next, count);
  let list = [], at = 0;

  function show(i) {
    at = (i + list.length) % list.length;
    const post = list[at];
    img.src = post.image;
    img.alt = post.caption || 'Photo';
    dlg.querySelector('.cap').textContent = post.caption || '';
    dlg.querySelector('.meta').textContent = metaText(post);
    for (const k of ['story', 'credit']) { const p = dlg.querySelector('.' + k); if (p) p.textContent = post[k] || ''; }
    const many = list.length > 1;
    prev.hidden = next.hidden = !many;
    count.textContent = many ? `${at + 1} / ${list.length}` : '';
    if (many) for (const n of [at + 1, at - 1]) new Image().src = list[(n + list.length) % list.length].image; // ready before you tap
  }

  prev.addEventListener('click', () => show(at - 1));
  next.addEventListener('click', () => show(at + 1));
  document.addEventListener('keydown', e => {
    if (!dlg.open || list.length < 2) return;
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
  let startX = null, startY = 0;
  img.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { startX = e.clientX; startY = e.clientY; } });
  img.addEventListener('pointerup', e => {
    if (startX === null || list.length < 2) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    startX = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(at + (dx < 0 ? 1 : -1));
  });
  img.addEventListener('pointercancel', () => { startX = null; });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('.close').addEventListener('click', () => dlg.close());
  return (posts, start = 0) => {
    list = Array.isArray(posts) ? posts : [posts];
    show(start);
    if (!dlg.open) dlg.showModal();
  };
}
