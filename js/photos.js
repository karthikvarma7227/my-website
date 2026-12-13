// Shared by the home and photography pages: loads posts.json and renders photo cards and the lightbox.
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
  img.src = post.image;
  img.alt = post.caption || 'Photo';
  img.loading = 'lazy';
  img.decoding = 'async';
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

function setupLightbox() {
  const dlg = document.getElementById('lightbox');
  const img = dlg.querySelector('img');
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('.close').addEventListener('click', () => dlg.close());
  return post => {
    img.src = post.image;
    img.alt = post.caption || 'Photo';
    dlg.querySelector('.cap').textContent = post.caption || '';
    dlg.querySelector('.meta').textContent = metaText(post);
    for (const k of ['story', 'credit']) { const p = dlg.querySelector('.' + k); if (p) p.textContent = post[k] || ''; }
    dlg.showModal();
  };
}
