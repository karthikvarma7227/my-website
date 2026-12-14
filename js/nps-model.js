// The rules for nps.json: which parks are visited, and each park's photo album (the first photo is the main one).
// Shared by the NPS page, Home, Photography and the admin; loads as window.NPSModel in a browser and with require() in tests.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.NPSModel = make();
})(this, function () {
  const MAX = { caption: 120, story: 1500, credit: 200 };
  const IMAGE = /^images\/parks\/[a-z0-9][a-z0-9-]*\.jpg$/;
  const copy = d => JSON.parse(JSON.stringify(d));
  const fullName = p => (/^National Park/.test(p.name) ? p.name : p.name + ' National Park');

  // Trimmed text fields; credit only when there is one
  function cleanPhoto(p) {
    const text = v => (typeof v === 'string' ? v.trim() : '');
    const out = { image: text(p && p.image), caption: text(p && p.caption), story: text(p && p.story) };
    const credit = text(p && p.credit);
    if (credit) out.credit = credit;
    return out;
  }

  // Every problem with the data, in plain words; an empty list means it is safe to publish.
  function validate(data, parks) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.visited) || !Array.isArray(data.albums))
      return ['nps.json needs a "visited" list and an "albums" list'];
    const errs = [], ids = new Set(parks.map(p => p.id)), visited = new Set(), parksSeen = new Set(), images = new Set();
    for (const v of data.visited) {
      if (!ids.has(v)) errs.push(`Unknown park "${v}" in the visited list`);
      else if (visited.has(v)) errs.push(`"${v}" is in the visited list twice`);
      visited.add(v);
    }
    for (const a of data.albums) {
      const park = a && a.park;
      if (!ids.has(park)) { errs.push(`Album for unknown park "${park}"`); continue; }
      if (parksSeen.has(park)) errs.push(`Two albums for "${park}"`);
      parksSeen.add(park);
      if (!visited.has(park)) errs.push(`"${park}" has photos but isn't marked visited`);
      if (!Array.isArray(a.photos) || !a.photos.length) { errs.push(`The "${park}" album has no photos`); continue; }
      a.photos.forEach((p, i) => {
        const where = `${park}, photo ${i + 1}`;
        if (!p || typeof p !== 'object') return errs.push(`${where} isn't a photo`);
        if (typeof p.image !== 'string' || !IMAGE.test(p.image)) errs.push(`${where}: bad image path "${p.image}"`);
        else if (images.has(p.image)) errs.push(`${where}: the same image is used twice`);
        images.add(p.image);
        for (const k of ['caption', 'story', 'credit']) {
          if (p[k] != null && typeof p[k] !== 'string') errs.push(`${where}: ${k} must be text`);
          else if ((p[k] || '').length > MAX[k]) errs.push(`${where}: ${k} is longer than ${MAX[k]} characters`);
        }
        if (typeof p.caption !== 'string' || !p.caption.trim()) errs.push(`${where}: needs a caption`);
      });
    }
    return errs;
  }

  // ---- changes: each returns new data and never touches the input ----
  function setVisited(data, park, on) {
    const d = copy(data);
    if (on) { if (!d.visited.includes(park)) d.visited.push(park); return d; }
    if (d.albums.some(a => a.park === park)) throw new Error('This park has photos. Delete them first, then mark it not visited.');
    d.visited = d.visited.filter(v => v !== park);
    return d;
  }

  // Replace a park's photos. A new album goes first (newest trip on top); no photos removes the album.
  function saveAlbum(data, park, photos) {
    const d = copy(data), list = photos.map(cleanPhoto), i = d.albums.findIndex(a => a.park === park);
    if (!list.length) { if (i >= 0) d.albums.splice(i, 1); return d; }
    if (i >= 0) d.albums[i].photos = list;
    else d.albums.unshift({ park, photos: list });
    if (!d.visited.includes(park)) d.visited.push(park);
    return d;
  }

  const imagesOf = d => new Set(d.albums.flatMap(a => (a.photos || []).map(p => p.image)));
  // Image files the old data used and the new data doesn't: safe to delete after publishing
  function droppedImages(before, after) {
    const keep = imagesOf(after);
    return [...imagesOf(before)].filter(img => !keep.has(img));
  }

  function newImagePath(park, taken, stamp) {
    for (let n = 0; ; n++) {
      const path = `images/parks/${park}-${stamp}${n ? '-' + n : ''}.jpg`;
      if (!taken.has(path)) return path;
    }
  }

  // Display copies for the photo grids and the Home carousel: images/x.jpg -> images/sm/x.jpg (the viewer shows the original).
  // A copy fills a 400px-wide 3:4 card on a 2x screen, so it looks the same there at about half the download.
  const small = path => path.replace(/^images\//, 'images/sm/');
  const smallScale = (w, h) => Math.min(1, Math.max(800 / w, 1067 / h)); // never enlarges
  // Show the copy, or the original if the copy is missing
  function useSmall(img, path) {
    img.onerror = () => { img.onerror = null; img.src = path; };
    img.src = small(path);
  }

  // What the public pages show: only known parks, only albums that still have a usable photo
  function view(data, parks) {
    const byId = new Map(parks.map(p => [p.id, p]));
    const visited = new Set((data && Array.isArray(data.visited) ? data.visited : []).filter(id => byId.has(id)));
    const albums = (data && Array.isArray(data.albums) ? data.albums : [])
      .filter(a => a && byId.has(a.park) && Array.isArray(a.photos))
      .map(a => ({ park: byId.get(a.park), photos: a.photos.filter(p => p && typeof p.image === 'string' && IMAGE.test(p.image)).map(cleanPhoto) }))
      .filter(a => a.photos.length);
    albums.forEach(a => visited.add(a.park.id));
    const done = parks.filter(p => visited.has(p.id));
    return {
      visited, albums,
      done: done.length, total: parks.length,
      percent: parks.length ? Math.round(done.length / parks.length * 100) : 0,
      states: new Set(done.map(p => p.state.split(/,| & /)[0].trim())).size,
      photos: albums.reduce((n, a) => n + a.photos.length, 0)
    };
  }

  return { MAX, IMAGE, fullName, cleanPhoto, validate, setVisited, saveAlbum, droppedImages, newImagePath, small, smallScale, useSmall, view };
});
