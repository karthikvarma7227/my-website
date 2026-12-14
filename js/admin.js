// Admin for the site. Karthik signs in with a username and password; the login server (_worker/worker.js)
// checks them, holds the GitHub key, and saves changes to the repo. GitHub Pages then publishes them.
const OWNER = 'karthikvarma7227', REPO = 'my-website', BRANCH = 'main';
const LOCAL = location.hostname === '127.0.0.1';
const WORKER = LOCAL ? 'http://127.0.0.1:8787' : 'https://kv-admin.karthikvarma7227.workers.dev';
const API = WORKER + '/gh';
// Freshly saved files show up on raw.githubusercontent.com right away; the site itself takes a minute
const IMG = LOCAL ? '' : `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/`;
const PAGE_PHOTOS = [
  { page: 'home', path: 'images/home.jpg', name: 'Home', tip: 'Full screen behind your name. A bigger photo looks sharper.' },
  { page: 'work', path: 'images/work.jpg', name: 'Work', tip: 'Fills the top of the page behind the title. Stand right of center; the title sits bottom left.' },
  { page: 'about', path: 'images/about.jpg', name: 'About', tip: 'Fills the top of the page behind the title. Stand right of center; the title sits bottom left.' }
];
const { fullName } = NPSModel;
let session = localStorage.getItem('admin_session');
const sessionValid = s => !!s && Number(s.split('.')[0]) > Date.now() / 1000; // "<expiry>.<signature>"

// ---- talking to GitHub through the login server ----
async function gh(path, opts = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      ...opts,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${session}`, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    const msg = (await res.json().catch(() => ({}))).message || res.statusText;
    if (res.status === 401) signOut(msg);
    const err = new Error(res.status === 403
      ? `The site's GitHub key can't save changes. On GitHub, set its Contents permission to “Read and write”. (GitHub said: ${msg})`
      : `${msg} (${res.status})`);
    err.status = res.status;
    throw err;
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

async function readJson(path) {
  const f = await gh(`/contents/${path}?ref=${BRANCH}`);
  return { data: JSON.parse(b64ToText(f.content)), sha: f.sha };
}

// One change at a time, so two saves never race each other
let queue = Promise.resolve();
const serial = fn => { const p = queue.then(fn); queue = p.catch(() => {}); return p; };

// Read the newest copy, apply the change, write it back. If something else saved in between (GitHub says 409),
// start over from the newer copy, so neither change is lost.
function commitJson(path, change, message, check = () => {}) {
  return serial(async () => {
    for (let attempt = 1; ; attempt++) {
      const { data, sha } = await readJson(path);
      const next = change(data);
      check(next);
      try {
        await gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: textToB64(JSON.stringify(next, null, 2) + '\n'), sha, branch: BRANCH }) });
        return { before: data, after: next };
      } catch (e) {
        if (e.status !== 409 || attempt >= 4) throw e;
      }
    }
  });
}

function commitNps(change, message) {
  return commitJson('nps.json', change, message, next => {
    const problems = NPSModel.validate(next, PARKS);
    if (problems.length) throw new Error("Can't save: " + problems[0]);
  }).then(r => { state.nps = r.after; renderParks(); return r; });
}

// New files only. A 409 here means another save moved the branch at the same moment: try again.
async function putFile(path, content, message, sha) {
  for (let attempt = 1; ; attempt++) {
    try { return await gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content, branch: BRANCH, ...(sha && { sha }) }) }); }
    catch (e) { if (e.status !== 409 || attempt >= 3) throw e; await new Promise(r => setTimeout(r, 400 * attempt)); }
  }
}

async function deleteFile(path) {
  const f = await gh(`/contents/${path}?ref=${BRANCH}`).catch(() => null);
  if (f) await gh(`/contents/${path}`, { method: 'DELETE', body: JSON.stringify({ message: `Delete ${path}`, sha: f.sha, branch: BRANCH }) });
}

// Re-drawing through a canvas shrinks big camera files and strips EXIF data, including GPS coordinates.
async function toJpeg(file, max = 2000) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw new Error(`Couldn't read ${file.name || 'this file'}. Try a JPEG or PNG (iPhone HEIC photos work in Safari).`); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  // Display P3 keeps iPhone colors; browsers without it fall back to sRGB
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
  const draw = (c, src) => { const g = c.getContext('2d', { colorSpace: 'display-p3' }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); };
  const c = canvas(bmp.width * scale, bmp.height * scale);
  draw(c, bmp);
  bmp.close?.();
  const jpeg = (cv, q) => new Promise(r => cv.toBlob(r, 'image/jpeg', q));
  const blob = await jpeg(c, .85);
  if (!blob) throw new Error(`Couldn't process ${file.name || 'this photo'}. Try a smaller photo.`);
  // The display copy for grids and the Home carousel (NPSModel.small); the original itself when that is already small
  const k = NPSModel.smallScale(c.width, c.height);
  let smBlob = blob;
  if (k < 1) { const s = canvas(c.width * k, c.height * k); draw(s, c); smBlob = (await jpeg(s, .82)) || blob; }
  const b64 = bytesToB64(new Uint8Array(await blob.arrayBuffer()));
  const sm = smBlob === blob ? b64 : bytesToB64(new Uint8Array(await smBlob.arrayBuffer()));
  return { b64, sm, url: URL.createObjectURL(blob) };
}

// ---- small page helpers ----
const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function setStatus(msg, isError = false, el = $('status')) { el.textContent = msg; el.classList.toggle('error', isError); }
let busyCount = 0;
function busy(on) { busyCount += on ? 1 : -1; document.body.classList.toggle('busy', busyCount > 0); }
function toast(msg, isError = false) {
  const t = make('div', { className: 'toast' + (isError ? ' error' : ''), textContent: msg });
  t.setAttribute('role', isError ? 'alert' : 'status');
  $('toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, isError ? 8000 : 4500);
}
function thumb(src, alt = '') {
  const img = make('img', { src, alt, loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.classList.add('broken'), { once: true });
  return img;
}

// ---- National parks ----
const state = { nps: null, filter: 'all' };

function renderParks() {
  const v = NPSModel.view(state.nps, PARKS);
  const albumOf = new Map(v.albums.map(a => [a.park.id, a]));
  $('pk-done').textContent = v.done;
  $('pk-total').textContent = v.total;
  $('pk-fill').style.width = (v.done / v.total * 100) + '%';
  $('pk-photos').textContent = `${plural(v.photos, 'photo')} across ${plural(v.albums.length, 'park')} · ${plural(v.states, 'state')}`;
  $('pk-list').replaceChildren(...PARKS.map(p => {
    const a = albumOf.get(p.id), yes = v.visited.has(p.id);
    const sw = make('input', { type: 'checkbox', className: 'visit', checked: yes });
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-label', `Visited ${fullName(p)}`);
    sw.addEventListener('change', () => toggleVisited(p, sw));
    const open = make('button', { type: 'button', className: 'open' },
      make('span', { className: 'thumb' }, a ? thumb(IMG + a.photos[0].image) : make('span', { textContent: p.name[0] })),
      make('span', { className: 'txt' }, make('b', { textContent: p.name }), make('small', {}, p.state + ' · ', make('span', { className: 'n', textContent: a ? plural(a.photos.length, 'photo') : 'No photos' }))));
    open.setAttribute('aria-label', `Edit photos for ${fullName(p)}`);
    open.addEventListener('click', () => openEditor(p));
    const li = make('li', { className: 'pk' + (yes ? ' yes' : '') + (a ? ' has' : '') }, open, make('label', { className: 'switch', title: 'Visited' }, sw, make('span')));
    li.dataset.park = p.id;
    li.dataset.find = `${p.name} ${fullName(p)} ${p.state}`.toLowerCase();
    return li;
  }));
  applyFilter();
}

function applyFilter() {
  const q = $('pk-search').value.trim().toLowerCase(), f = state.filter;
  let shown = 0;
  for (const li of $('pk-list').children) {
    const ok = (!q || li.dataset.find.includes(q)) &&
      (f === 'all' || (f === 'yes' && li.classList.contains('yes')) || (f === 'no' && !li.classList.contains('yes')) || (f === 'photos' && li.classList.contains('has')));
    li.hidden = !ok;
    shown += ok;
  }
  $('pk-empty').hidden = shown > 0;
}

async function toggleVisited(p, sw) {
  const on = sw.checked;
  sw.disabled = true;
  busy(true);
  try {
    await commitNps(d => NPSModel.setVisited(d, p.id, on), `${on ? 'Visited' : 'Not visited'}: ${fullName(p)}`);
    toast(`${fullName(p)} marked ${on ? 'visited' : 'not visited'}.`);
  } catch (e) {
    sw.checked = !on;
    if (session) toast(e.message, true);
  } finally {
    sw.disabled = false;
    busy(false);
  }
}

// ---- one park's photo editor ----
const ed = { park: null, items: [], start: '', saving: false };
const snapshot = items => JSON.stringify(items.map(it => [it.image || it.key, it.caption, it.story, it.credit]));
const dirty = () => !!ed.park && snapshot(ed.items) !== ed.start;

function openEditor(p) {
  if ($('editor').open && !closeEditor()) return;
  const album = (state.nps.albums || []).find(a => a.park === p.id);
  ed.park = p;
  ed.items = (album ? album.photos : []).map(ph => ({ image: ph.image, caption: ph.caption || '', story: ph.story || '', credit: ph.credit || '' }));
  ed.start = snapshot(ed.items);
  $('ed-title').textContent = fullName(p);
  $('ed-sub').textContent = `${p.state} · ${state.nps.visited.includes(p.id) ? '✓ Visited' : 'Not visited yet'}`;
  setStatus('', false, $('ed-status'));
  renderEditor();
  $('editor').showModal();
  $('editor').querySelector('.ed-body').scrollTop = 0;
}

function closeEditor(force = false) {
  if (ed.saving && !force) return false;
  if (!force && dirty() && !confirm('Discard your changes to this park?')) return false;
  for (const it of ed.items) if (it.url) URL.revokeObjectURL(it.url);
  ed.park = null; ed.items = []; ed.start = '';
  if ($('editor').open) $('editor').close();
  return true;
}

function renderEditor() {
  const n = ed.items.length;
  $('ed-list').replaceChildren(...ed.items.map((it, i) => {
    const field = (label, el) => make('label', { className: 'field' }, label, el);
    const cap = make('input', { className: 'cap', value: it.caption, maxLength: NPSModel.MAX.caption, required: true, placeholder: 'A short title, e.g. "Sunrise at the rim"' });
    const story = make('textarea', { className: 'story', value: it.story, maxLength: NPSModel.MAX.story, rows: 3, placeholder: 'A few sentences people read when they open the photo' });
    const credit = make('input', { className: 'credit', value: it.credit, maxLength: NPSModel.MAX.credit, placeholder: 'Only if someone else took it' });
    cap.addEventListener('input', () => { it.caption = cap.value; if (cap.value.trim()) li.classList.remove('bad'); });
    story.addEventListener('input', () => { it.story = story.value; });
    credit.addEventListener('input', () => { it.credit = credit.value; });
    const btn = (cls, text, label, fn, off) => {
      const b = make('button', { type: 'button', className: cls, textContent: text, disabled: !!off });
      b.setAttribute('aria-label', label);
      b.addEventListener('click', fn);
      return b;
    };
    const move = to => { ed.items.splice(to, 0, ed.items.splice(i, 1)[0]); renderEditor(); };
    const li = make('li', { className: 'ph' + (i === 0 ? ' main' : '') + (it.b64 ? ' new' : '') },
      make('div', { className: 'ph-img' }, thumb(it.url || IMG + it.image, it.caption), make('span', { className: 'badge', textContent: i === 0 ? 'Main' : it.b64 ? 'New' : String(i + 1) })),
      make('div', { className: 'ph-fields' }, field('Caption', cap), field('Story', story), field('Credit', credit)),
      make('div', { className: 'ph-actions' },
        btn('main', '★ Make main', 'Make this the main photo', () => move(0), i === 0),
        btn('up', '↑', 'Move up', () => move(i - 1), i === 0),
        btn('down', '↓', 'Move down', () => move(i + 1), i === n - 1),
        btn('del', 'Delete', 'Delete this photo', () => { if (it.url) URL.revokeObjectURL(it.url); ed.items.splice(i, 1); renderEditor(); })));
    return li;
  }));
  if (!n) $('ed-list').append(make('li', { className: 'none', textContent: 'No photos yet. Add some below.' }));
}

async function addFiles(files) {
  const list = [...files].filter(Boolean);
  if (!list.length) return;
  busy(true);
  let added = 0;
  try {
    for (const file of list) {
      setStatus(`Preparing ${list.length > 1 ? `photo ${added + 1} of ${list.length}` : 'photo'}…`, false, $('ed-status'));
      const { b64, sm, url } = await toJpeg(file);
      if (!ed.park) { URL.revokeObjectURL(url); return; } // editor closed meanwhile
      ed.items.push({ key: 'new-' + Math.random().toString(36).slice(2), b64, sm, url, caption: '', story: '', credit: '' });
      added++;
      renderEditor();
    }
    setStatus(`${plural(added, 'photo')} added. Give each a caption, then Save.`, false, $('ed-status'));
    $('ed-list').querySelector('li.new input.cap')?.focus();
  } catch (e) {
    setStatus(e.message, true, $('ed-status'));
  } finally {
    busy(false);
  }
}

async function saveEditor() {
  if (ed.saving || !ed.park) return;
  const rows = [...$('ed-list').querySelectorAll('li.ph')];
  const missing = ed.items.map((it, i) => !it.caption.trim() && rows[i]).filter(Boolean);
  rows.forEach(r => r.classList.remove('bad'));
  if (missing.length) {
    missing.forEach(r => r.classList.add('bad'));
    missing[0].querySelector('input.cap').focus();
    return setStatus(missing.length > 1 ? `Add a caption to ${missing.length} photos.` : 'Add a caption to the highlighted photo.', true, $('ed-status'));
  }
  if (!dirty()) return closeEditor(true);
  const kept = new Set(ed.items.map(it => it.image));
  const removed = JSON.parse(ed.start).filter(([img]) => !kept.has(img)).length;
  if (removed && !confirm(`Delete ${plural(removed, 'photo')} from the site? This can't be undone.`)) return;

  const park = ed.park, items = ed.items, fresh = items.filter(it => it.b64 && !it.uploaded);
  const progress = $('ed-progress');
  ed.saving = true;
  busy(true);
  $('editor').classList.add('saving');
  progress.hidden = !fresh.length;
  try {
    const taken = new Set(state.nps.albums.flatMap(a => a.photos.map(p => p.image)));
    items.forEach(it => it.uploaded && taken.add(it.uploaded));
    const stamp = Date.now().toString(36);
    for (const [i, it] of fresh.entries()) {
      setStatus(`Uploading photo ${i + 1} of ${fresh.length}…`, false, $('ed-status'));
      progress.firstElementChild.style.width = (i / fresh.length * 100) + '%';
      const path = NPSModel.newImagePath(park.id, taken, stamp);
      taken.add(path);
      await serial(() => putFile(path, it.b64, `Add photo for ${fullName(park)}`));
      await serial(() => putFile(NPSModel.small(path), it.sm, `Add display copy for ${fullName(park)}`)).catch(() => {}); // without it the pages show the original
      it.uploaded = path; // a retry after a later failure won't upload it again
    }
    progress.firstElementChild.style.width = '100%';
    setStatus('Publishing…', false, $('ed-status'));
    const photos = items.map(it => ({ image: it.image || it.uploaded, caption: it.caption, story: it.story, credit: it.credit }));
    const { before, after } = await commitNps(d => NPSModel.saveAlbum(d, park.id, photos), `Update ${fullName(park)} photos`);
    ed.saving = false;
    closeEditor(true);
    toast(`Saved ${fullName(park)}. The site updates in about a minute.`);
    for (const img of NPSModel.droppedImages(before, after)) // a leftover file is harmless
      for (const f of [img, NPSModel.small(img)]) await serial(() => deleteFile(f)).catch(() => {});
  } catch (e) {
    if (ed.park) setStatus(e.message, true, $('ed-status'));
  } finally {
    ed.saving = false;
    progress.hidden = true;
    $('editor').classList.remove('saving');
    busy(false);
  }
}

// ---- Photography posts ----
async function renderPosts() {
  const { data: posts } = await readJson('posts.json');
  $('post-count').textContent = posts.length ? `(${posts.length})` : '';
  $('post-list').replaceChildren(...posts.map(p => {
    const del = make('button', { type: 'button', className: 'btn danger small del', textContent: 'Delete' });
    del.addEventListener('click', async () => {
      if (!confirm(`Delete "${p.caption || 'this photo'}" from the site? This can't be undone.`)) return;
      del.disabled = true;
      busy(true);
      try {
        await commitJson('posts.json', list => list.filter(x => x.id !== p.id), `Remove post ${p.id}`);
        for (const f of [p.image, NPSModel.small(p.image)]) await serial(() => deleteFile(f)).catch(() => {});
        toast('Deleted. The site updates in about a minute.');
        await renderPosts();
      } catch (e) { toast(e.message, true); del.disabled = false; }
      finally { busy(false); }
    });
    return make('li', { className: 'panel post' }, thumb(IMG + p.image, p.caption),
      make('div', {}, make('p', { className: 'cap', textContent: p.caption || '(no caption)' }), make('p', { className: 'muted', textContent: [p.location, p.date].filter(Boolean).join(' · ') })), del);
  }));
  if (!posts.length) $('post-list').append(make('li', { className: 'none', textContent: 'No posts yet.' }));
}

async function addPost({ file, caption, location, date }) {
  const id = Date.now().toString(36);
  const image = `images/photos/${date || 'photo'}-${id}.jpg`;
  setStatus('Resizing photo…');
  const { b64, sm, url } = await toJpeg(file);
  URL.revokeObjectURL(url);
  setStatus('Uploading photo…');
  await serial(() => putFile(image, b64, `Add photo ${image}`));
  await serial(() => putFile(NPSModel.small(image), sm, `Add display copy ${image}`)).catch(() => {}); // without it the pages show the original
  setStatus('Publishing post…');
  await commitJson('posts.json', posts => [{ id, image, caption, location, date }, ...posts], `Post photo: ${caption.slice(0, 60)}`);
}

// ---- Page photos ----
function renderPages() {
  $('pages').replaceChildren(...PAGE_PHOTOS.map(({ page, path, name, tip }) => {
    const current = () => IMG + path + '?t=' + Date.now();
    const img = thumb(current(), `Current ${name} photo`);
    const input = make('input', { type: 'file', accept: 'image/*' });
    const use = make('button', { type: 'button', className: 'btn primary use', textContent: 'Use this photo', hidden: true });
    const undo = make('button', { type: 'button', className: 'btn ghost', textContent: 'Cancel', hidden: true });
    const st = make('p', { className: 'status st' });
    st.setAttribute('aria-live', 'polite');
    let preview = null;
    const reset = () => { if (preview) URL.revokeObjectURL(preview); preview = null; input.value = ''; use.hidden = undo.hidden = true; };
    input.addEventListener('change', () => {
      if (!input.files[0]) return;
      if (preview) URL.revokeObjectURL(preview);
      img.src = preview = URL.createObjectURL(input.files[0]);
      img.classList.remove('broken');
      use.hidden = undo.hidden = false;
      setStatus('Preview only. Nothing changes on the site until you tap “Use this photo”.', false, st);
    });
    undo.addEventListener('click', () => { reset(); img.src = current(); setStatus('', false, st); });
    use.addEventListener('click', async () => {
      use.disabled = true;
      busy(true);
      try {
        setStatus('Uploading…', false, st);
        const { b64, sm, url } = await toJpeg(input.files[0]); // full size (2000px): Home shows it full screen
        for (const [file, data] of [[path, b64], [NPSModel.small(path), sm]]) { // the copy: About's photo is also in the Home carousel
          const existing = await gh(`/contents/${file}?ref=${BRANCH}`).catch(() => null); // none yet on first upload
          await serial(() => putFile(file, data, `Update ${page} page photo`, existing?.sha));
        }
        reset();
        img.src = url; // the new photo, until the site catches up
        setStatus('Photo updated. The site shows it within about 10 minutes.', false, st);
      } catch (e) {
        setStatus(e.message, true, st);
      } finally {
        use.disabled = false;
        busy(false);
      }
    });
    const card = make('div', { className: 'panel pg' }, make('div', { className: 'pg-img' }, img), make('h3', { textContent: name }), make('p', { className: 'muted', textContent: tip }),
      make('div', { className: 'actions' }, make('label', { className: 'btn' }, 'Choose photo', input), use, undo), st);
    card.dataset.page = page;
    return card;
  }));
}

// ---- Places on the About page globe ----
// City search by Open-Meteo (free, no key; GeoNames data, CC BY 4.0). One request per search, not per keystroke.
const label = p => [p.name, ['United States', 'India'].includes(p.country) ? p.region : p.country].filter(Boolean).join(', ');
const sameCity = (a, b) => a.name === b.name && a.region === b.region && a.country === b.country;

// "Austin" or "Austin, Texas": the part after the comma ranks matching states or countries first; India and the USA come next
async function findCity(text) {
  const [name, ...rest] = text.split(',').map(s => s.trim());
  let hint = rest.join(' ').toLowerCase();
  if (['usa', 'us', 'america'].includes(hint)) hint = 'united states';
  if (name.length < 2) return [];
  const res = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=' + encodeURIComponent(name));
  if (!res.ok) throw new Error(`City search failed (${res.status}). Try again in a minute.`);
  const { results = [] } = await res.json();
  const score = r => (hint && [r.admin1, r.country].some(x => x?.toLowerCase().startsWith(hint)) ? 2 : 0) + (['IN', 'US'].includes(r.country_code) ? 1 : 0);
  return results
    .filter(r => r.name && Math.abs(r.latitude) <= 90 && Math.abs(r.longitude) <= 180)
    .map((r, i) => ({ r, i, s: score(r) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 5)
    .map(({ r }) => ({ name: r.name, region: r.admin1 || '', country: r.country || '', lat: +r.latitude.toFixed(2), lon: +r.longitude.toFixed(2) }));
}

async function renderPlaces() {
  const { data: places } = await readJson('places.json');
  $('pl-count').textContent = places.length ? `(${places.length})` : '';
  $('pl-list').replaceChildren(...places.map(p => {
    const del = make('button', { type: 'button', className: 'btn danger small', textContent: 'Remove' });
    del.addEventListener('click', async () => {
      if (!confirm(`Remove ${label(p)} from the globe?`)) return;
      del.disabled = true;
      busy(true);
      try {
        await commitJson('places.json', list => list.filter(x => !sameCity(x, p)), `Remove place: ${label(p)}`);
        toast('Removed. The site updates in about a minute.');
        await renderPlaces();
      } catch (e) { toast(e.message, true); del.disabled = false; }
      finally { busy(false); }
    });
    return make('li', { className: 'panel place' },
      make('div', {}, make('p', { className: 'cap', textContent: label(p) }), make('p', { className: 'muted', textContent: p.country })), del);
  }));
  if (!places.length) $('pl-list').append(make('li', { className: 'none', textContent: 'No places yet.' }));
}

async function addPlace(place, picks) {
  const st = $('pl-status');
  picks.forEach(b => b.disabled = true);
  busy(true);
  try {
    setStatus('Saving…', false, st);
    await commitJson('places.json', list => {
      if (list.some(x => sameCity(x, place))) throw new Error(`${label(place)} is already on your list.`);
      return [...list, place];
    }, `Add place: ${label(place)}`);
    $('place-form').reset();
    $('pl-results').replaceChildren();
    setStatus(`Added ${label(place)}. The globe shows it in about a minute.`, false, st);
    await renderPlaces();
  } catch (e) {
    setStatus(e.message, true, st);
    picks.forEach(b => b.disabled = false);
  } finally { busy(false); }
}

// ---- tabs, sign in, sign out ----
function selectTab(name) {
  for (const t of $('tabs').querySelectorAll('[role=tab]')) {
    const on = t.dataset.tab === name;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    $('tab-' + t.dataset.tab).hidden = !on;
  }
}
$('tabs').addEventListener('click', e => { const t = e.target.closest('[role=tab]'); if (t) selectTab(t.dataset.tab); });
$('tabs').addEventListener('keydown', e => {
  const tabs = [...$('tabs').querySelectorAll('[role=tab]')], i = tabs.indexOf(document.activeElement);
  if (i < 0 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
  selectTab(next.dataset.tab);
  next.focus();
});

async function showApp(signedIn) {
  $('login').hidden = signedIn;
  $('app').hidden = !signedIn;
  $('hello').textContent = signedIn ? 'Parks, photos, places and page images. Changes go live in about a minute.' : 'Sign in to manage the site.';
  if (!signedIn) return;
  renderPages();
  renderPosts().catch(e => setStatus(e.message, true));
  renderPlaces().catch(e => setStatus(e.message, true, $('pl-status')));
  try {
    state.nps = (await readJson('nps.json')).data;
    renderParks();
  } catch (e) {
    if (session) toast("Couldn't load the parks: " + e.message, true);
  }
}

function signOut(message = '') {
  localStorage.removeItem('admin_session');
  session = null;
  closeEditor(true);
  $('login-status').textContent = message;
  showApp(false);
}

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
    loginStatus.textContent = err.name === 'TypeError' ? "Couldn't reach the login server. Check your connection and try again." : err.message;
  }
});
$('logout').addEventListener('click', () => { if (closeEditor()) signOut(); });

$('pk-search').addEventListener('input', applyFilter);
$('pk-filter').addEventListener('click', e => {
  const b = e.target.closest('[data-f]');
  if (!b) return;
  state.filter = b.dataset.f;
  for (const x of $('pk-filter').children) x.setAttribute('aria-pressed', x === b);
  applyFilter();
});

$('ed-files').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
$('ed-save').addEventListener('click', saveEditor);
$('ed-close').addEventListener('click', () => closeEditor());
$('ed-cancel').addEventListener('click', () => closeEditor());
$('editor').addEventListener('cancel', e => { e.preventDefault(); closeEditor(); }); // Escape key
$('editor').addEventListener('click', e => { if (e.target === $('editor')) closeEditor(); }); // tap outside

// Drag and drop onto any drop area fills its file input
for (const drop of document.querySelectorAll('.drop')) {
  const input = drop.querySelector('input[type=file]');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => {
    e.preventDefault();
    drop.classList.remove('over');
    if (!e.dataTransfer.files.length) return;
    input.files = e.dataTransfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

$('photo').addEventListener('change', () => {
  const f = $('photo').files[0], prev = $('preview');
  if (prev.src.startsWith('blob:')) URL.revokeObjectURL(prev.src);
  prev.hidden = !f;
  if (f) prev.src = URL.createObjectURL(f);
  prev.closest('.drop').classList.toggle('filled', !!f);
});
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
$('date').value = today();

$('post-form').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('post-btn');
  btn.disabled = true;
  busy(true);
  try {
    await addPost({ file: $('photo').files[0], caption: $('caption').value.trim(), location: $('location').value.trim(), date: $('date').value });
    e.target.reset();
    $('date').value = today();
    $('preview').hidden = true;
    $('preview').closest('.drop').classList.remove('filled');
    setStatus('Posted! It will show on the site in about a minute.');
    await renderPosts();
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    btn.disabled = false;
    busy(false);
  }
});

$('place-form').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('pl-find'), st = $('pl-status');
  btn.disabled = true;
  $('pl-results').replaceChildren();
  setStatus('Looking up…', false, st);
  try {
    const found = await findCity($('pl-city').value);
    if (!found.length) return setStatus('No city by that name. Check the spelling, or try the nearest bigger city.', true, st);
    setStatus('Which one? Tap it to add it.', false, st);
    const picks = found.map(c => {
      const b = make('button', { type: 'button', className: 'btn pick' }, make('b', { textContent: c.name }), make('span', { className: 'muted', textContent: [c.region, c.country].filter(Boolean).join(', ') }));
      b.addEventListener('click', () => addPlace(c, picks));
      return b;
    });
    $('pl-results').replaceChildren(...picks.map(b => make('li', {}, b)));
  } catch (err) {
    setStatus(err.name === 'TypeError' ? "Couldn't reach the city search. Check your connection and try again." : err.message, true, st);
  } finally { btn.disabled = false; }
});

// Don't lose unsaved park edits or an upload in progress by closing the tab
addEventListener('beforeunload', e => { if (dirty() || busyCount) { e.preventDefault(); e.returnValue = ''; } });

if (!sessionValid(session)) localStorage.removeItem('admin_session');
showApp(sessionValid(session));
