// Admin for the site. Karthik signs in with a username and password; the login server (_worker/worker.js)
// checks them, holds the GitHub key, and saves changes to the repo. GitHub Pages then publishes them.
const OWNER = 'karthikvarma7227', REPO = 'my-website', BRANCH = 'main';
const WORKER = location.hostname === '127.0.0.1' ? 'http://127.0.0.1:8787' : 'https://kv-admin.karthikvarma7227.workers.dev';
const API = WORKER + '/gh';
const RAW = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/`;
const PAGE_PHOTOS = { home: 'images/home.jpg', work: 'images/work.jpg', about: 'images/about.jpg' };
let session = localStorage.getItem('admin_session');
const sessionValid = s => !!s && Number(s.split('.')[0]) > Date.now() / 1000; // "<expiry>.<signature>"

async function gh(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${session}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }
  });
  if (!res.ok) {
    const msg = (await res.json().catch(() => ({}))).message || res.statusText;
    if (res.status === 401) signOut(msg);
    if (res.status === 403) throw new Error(`The site's GitHub key can't save changes. On GitHub, set its Contents permission to “Read and write”. (GitHub said: ${msg})`);
    throw new Error(`${msg} (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

function bytesToB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const textToB64 = s => bytesToB64(new TextEncoder().encode(s));
const b64ToText = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function readPosts() {
  const f = await gh(`/contents/posts.json?ref=${BRANCH}`);
  return { posts: JSON.parse(b64ToText(f.content)), sha: f.sha };
}

function writePosts(posts, sha, message) {
  return gh('/contents/posts.json', {
    method: 'PUT',
    body: JSON.stringify({ message, content: textToB64(JSON.stringify(posts, null, 2) + '\n'), sha, branch: BRANCH })
  });
}

// Re-drawing through a canvas shrinks big camera files and strips EXIF data, including GPS coordinates.
async function toJpegB64(file, max = 2000) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error("Couldn't read this image. Try a JPEG or PNG (HEIC works in Safari)."); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
  return bytesToB64(new Uint8Array(await blob.arrayBuffer()));
}

async function addPost({ file, caption, location, date }) {
  const id = Date.now().toString(36);
  const image = `images/photos/${date}-${id}.jpg`;
  setStatus('Resizing photo…');
  const content = await toJpegB64(file);
  setStatus('Uploading photo…');
  await gh(`/contents/${image}`, { method: 'PUT', body: JSON.stringify({ message: `Add photo ${image}`, content, branch: BRANCH }) });
  setStatus('Publishing post…');
  const { posts, sha } = await readPosts();
  posts.unshift({ id, image, caption, location, date });
  await writePosts(posts, sha, `Post photo: ${caption || image}`);
}

async function setPagePhoto(page, file) {
  const path = PAGE_PHOTOS[page];
  const content = await toJpegB64(file); // full size (2000px): Home shows it full screen
  const existing = await gh(`/contents/${path}?ref=${BRANCH}`).catch(() => null); // none yet on first upload
  await gh(`/contents/${path}`, {
    method: 'PUT',
    body: JSON.stringify({ message: `Update ${page} page photo`, content, branch: BRANCH, ...(existing && { sha: existing.sha }) })
  });
}

async function deletePost(id) {
  const { posts, sha } = await readPosts();
  const post = posts.find(p => p.id === id);
  if (!post) return;
  await writePosts(posts.filter(p => p.id !== id), sha, `Remove post ${id}`);
  const file = await gh(`/contents/${post.image}?ref=${BRANCH}`).catch(() => null);
  if (file) await gh(`/contents/${post.image}`, { method: 'DELETE', body: JSON.stringify({ message: `Delete ${post.image}`, sha: file.sha, branch: BRANCH }) });
}

// ---- page wiring ----
const $ = id => document.getElementById(id);
function setStatus(msg, isError = false, el = $('status')) { el.textContent = msg; el.classList.toggle('error', isError); }

function showPagePhoto() {
  const img = $('page-photo-current');
  img.hidden = false;
  img.src = RAW + PAGE_PHOTOS[$('photo-page').value] + '?t=' + Date.now();
}

async function renderList() {
  const list = $('post-list');
  const { posts } = await readPosts();
  $('post-count').textContent = posts.length ? `(${posts.length})` : '';
  list.replaceChildren(...posts.map(p => {
    const li = document.createElement('li');
    li.className = 'card';
    const img = document.createElement('img');
    img.src = RAW + p.image;
    img.alt = '';
    const text = document.createElement('div');
    const cap = document.createElement('p');
    cap.textContent = p.caption || '(no caption)';
    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = [p.location, p.date].filter(Boolean).join(' · ');
    text.append(cap, meta);
    const del = document.createElement('button');
    del.className = 'btn danger';
    del.type = 'button';
    del.textContent = 'Delete';
    del.addEventListener('click', async () => {
      if (!confirm(`Delete "${p.caption || 'this photo'}" from the site?`)) return;
      del.disabled = true;
      try { await deletePost(p.id); setStatus('Deleted. The site updates in about a minute.'); await renderList(); }
      catch (e) { setStatus(e.message, true); del.disabled = false; }
    });
    li.append(img, text, del);
    return li;
  }));
  if (!posts.length) list.innerHTML = '<li class="muted">No posts yet.</li>';
}

function showApp(signedIn) {
  $('login').hidden = signedIn;
  $('app').hidden = !signedIn;
  if (signedIn) { showPagePhoto(); renderList().catch(e => setStatus(e.message, true)); }
}

function signOut(message = '') {
  localStorage.removeItem('admin_session');
  session = null;
  $('login-status').textContent = message;
  showApp(false);
}

$('photo-page').addEventListener('change', showPagePhoto);

$('page-photo-form').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('page-photo-btn'), el = $('page-photo-status');
  btn.disabled = true;
  try {
    setStatus('Uploading…', false, el);
    await setPagePhoto($('photo-page').value, $('page-photo').files[0]);
    $('page-photo').value = '';
    setStatus('Photo updated. The site shows it within about 10 minutes.', false, el);
    showPagePhoto();
  } catch (err) {
    setStatus(err.message, true, el);
  } finally {
    btn.disabled = false;
  }
});

$('login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const loginStatus = $('login-status');
  loginStatus.textContent = 'Signing in…';
  try {
    const res = await fetch(WORKER + '/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: $('username').value.trim(), password: $('password').value })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.message || `Sign-in failed (${res.status})`);
    session = body.session;
    localStorage.setItem('admin_session', session);
    $('password').value = '';
    loginStatus.textContent = '';
    showApp(true);
  } catch (err) {
    loginStatus.textContent = err instanceof TypeError ? "Couldn't reach the login server. Try again in a moment." : err.message;
  }
});

$('logout').addEventListener('click', () => signOut());

$('photo').addEventListener('change', () => {
  const f = $('photo').files[0];
  const prev = $('preview');
  prev.hidden = !f;
  if (f) prev.src = URL.createObjectURL(f);
});

$('date').value = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time

$('post-form').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('post-btn');
  btn.disabled = true;
  try {
    await addPost({
      file: $('photo').files[0],
      caption: $('caption').value.trim(),
      location: $('location').value.trim(),
      date: $('date').value
    });
    e.target.reset();
    $('date').value = new Date().toLocaleDateString('en-CA');
    $('preview').hidden = true;
    setStatus('Posted! It will show on the site in about a minute.');
    await renderList();
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    btn.disabled = false;
  }
});

if (!sessionValid(session)) localStorage.removeItem('admin_session');
showApp(sessionValid(session));
