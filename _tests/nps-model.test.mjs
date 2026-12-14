// Unit tests for js/nps-model.js. Run: node --test _tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../js/nps-model.js';
import PARKS from '../js/parks.js';

const img = (park, n = '') => `images/parks/${park}${n}.jpg`;
const photo = (park, n = '', extra = {}) => ({ image: img(park, n), caption: `Cap ${park}${n}`, story: 'A story.', ...extra });
const base = () => ({ visited: ['zion', 'arches', 'acadia'], albums: [{ park: 'zion', photos: [photo('zion')] }, { park: 'arches', photos: [photo('arches'), photo('arches', '-2')] }] });

test('good data has no problems', () => assert.deepEqual(M.validate(base(), PARKS), []));

test('validate catches every kind of bad data', () => {
  const cases = [
    [null, /needs a "visited"/],
    [{ visited: [] }, /needs a "visited"/],
    [{ visited: 'zion', albums: [] }, /needs a "visited"/],
    [{ visited: ['mars'], albums: [] }, /Unknown park "mars"/],
    [{ visited: ['zion', 'zion'], albums: [] }, /twice/],
    [{ visited: ['zion'], albums: [{ park: 'mars', photos: [photo('zion')] }] }, /unknown park "mars"/],
    [{ visited: ['zion'], albums: [null] }, /unknown park/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion')] }, { park: 'zion', photos: [photo('zion', 2)] }] }, /Two albums/],
    [{ visited: [], albums: [{ park: 'zion', photos: [photo('zion')] }] }, /isn't marked visited/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [] }] }, /has no photos/],
    [{ visited: ['zion'], albums: [{ park: 'zion' }] }, /has no photos/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [null] }] }, /isn't a photo/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { image: '../../etc/passwd' })] }] }, /bad image path/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { image: 'https://evil.example/x.jpg' })] }] }, /bad image path/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { image: 'images/parks/Zion.JPG' })] }] }, /bad image path/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { image: 42 })] }] }, /bad image path/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion'), photo('zion')] }] }, /used twice/],
    [{ visited: ['zion', 'arches'], albums: [{ park: 'zion', photos: [photo('zion')] }, { park: 'arches', photos: [photo('zion')] }] }, /used twice/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { caption: '   ' })] }] }, /needs a caption/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { caption: undefined })] }] }, /needs a caption/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { caption: 7 })] }] }, /caption must be text/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { story: 'x'.repeat(M.MAX.story + 1) })] }] }, /story is longer/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { caption: 'x'.repeat(M.MAX.caption + 1) })] }] }, /caption is longer/],
    [{ visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { credit: {} })] }] }, /credit must be text/],
  ];
  for (const [data, re] of cases) assert.match(M.validate(data, PARKS).join('\n'), re, JSON.stringify(data));
});

test('limits are inclusive', () => {
  const d = { visited: ['zion'], albums: [{ park: 'zion', photos: [photo('zion', '', { caption: 'x'.repeat(M.MAX.caption), story: 'y'.repeat(M.MAX.story), credit: 'z'.repeat(M.MAX.credit) })] }] };
  assert.deepEqual(M.validate(d, PARKS), []);
});

test('setVisited adds once, removes, and refuses a park with photos', () => {
  const d = base();
  const on = M.setVisited(M.setVisited(d, 'olympic', true), 'olympic', true);
  assert.equal(on.visited.filter(v => v === 'olympic').length, 1);
  assert.ok(!M.setVisited(on, 'olympic', false).visited.includes('olympic'));
  assert.ok(!M.setVisited(d, 'acadia', false).visited.includes('acadia'));
  assert.throws(() => M.setVisited(d, 'zion', false), /has photos/);
  assert.deepEqual(d, base(), 'input untouched');
});

test('saveAlbum: replace, reorder, new album first, empty removes, marks visited', () => {
  const d = base();
  const re = M.saveAlbum(d, 'arches', [photo('arches', '-2'), photo('arches')]);
  assert.equal(re.albums[1].photos[0].image, img('arches', '-2'), 'reorder keeps album position');
  const added = M.saveAlbum(d, 'olympic', [photo('olympic')]);
  assert.equal(added.albums[0].park, 'olympic');
  assert.ok(added.visited.includes('olympic'));
  assert.deepEqual(M.validate(added, PARKS), []);
  const gone = M.saveAlbum(d, 'zion', []);
  assert.ok(!gone.albums.some(a => a.park === 'zion'));
  assert.ok(gone.visited.includes('zion'), 'still visited after photos are gone');
  assert.deepEqual(M.saveAlbum(d, 'olympic', []), d, 'empty save on a park without an album changes nothing');
  assert.deepEqual(d, base(), 'input untouched');
});

test('saveAlbum trims text and drops an empty credit, keeping odd characters as plain text', () => {
  const nasty = '<img src=x onerror=alert(1)> "quotes" & ampersands — café ☕ 🌅';
  const d = M.saveAlbum(base(), 'zion', [{ image: img('zion'), caption: `  ${nasty}  `, story: '\n line\n', credit: '   ', extra: 'dropped' }]);
  assert.deepEqual(d.albums[0].photos[0], { image: img('zion'), caption: nasty, story: 'line' });
});

test('droppedImages lists only files no longer used anywhere', () => {
  const d = base();
  const after = M.saveAlbum(M.saveAlbum(d, 'arches', [photo('arches', '-2')]), 'zion', []);
  assert.deepEqual(M.droppedImages(d, after).sort(), [img('arches'), img('zion')]);
  assert.deepEqual(M.droppedImages(d, d), []);
  // an image moved to another park is not dropped
  const moved = M.saveAlbum(M.saveAlbum(d, 'zion', []), 'acadia', [photo('zion')]);
  assert.deepEqual(M.droppedImages(d, moved), []);
});

test('newImagePath is valid, unique and avoids taken names', () => {
  const taken = new Set([img('zion', '-abc'), img('zion', '-abc-1')]);
  const p = M.newImagePath('zion', taken, 'abc');
  assert.equal(p, img('zion', '-abc-2'));
  assert.match(p, M.IMAGE);
  for (const park of PARKS) assert.match(M.newImagePath(park.id, new Set(), Date.now().toString(36)), M.IMAGE, park.id);
});

test('view: counts, unknown parks and broken photos are skipped', () => {
  const v = M.view({ visited: ['zion', 'arches', 'mars', 'acadia'], albums: [{ park: 'mars', photos: [photo('zion')] }, { park: 'zion', photos: [{ image: 'bad' }] }, { park: 'everglades', photos: [photo('everglades')] }, base().albums[1]] }, PARKS);
  assert.deepEqual(v.albums.map(a => a.park.id), ['everglades', 'arches'], 'zion has no usable photo; mars unknown');
  assert.equal(v.done, 4, 'everglades counts as visited because it has photos');
  assert.equal(v.total, 64);
  assert.equal(v.photos, 3);
  assert.equal(v.percent, Math.round(4 / 64 * 100));
  assert.deepEqual(M.view(null, PARKS).albums, []);
  assert.equal(M.view({ visited: 'x', albums: 5 }, PARKS).done, 0);
});

test('fullName', () => {
  assert.equal(M.fullName({ name: 'Zion' }), 'Zion National Park');
  assert.equal(M.fullName({ name: 'National Park of American Samoa' }), 'National Park of American Samoa');
});

test('fuzz: random edits never produce data that fails validation', () => {
  let seed = 7; // mulberry32: repeatable random numbers
  const rnd = n => { let t = (seed += 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % n; };
  const words = ['Zion', '<b>x</b>', '🌄', '"', "'", '\\', '\u0000', '  ', 'é', '&amp;', '</script>'];
  let d = { visited: [], albums: [] }, stamp = 0;
  for (let step = 0; step < 3000; step++) {
    const park = PARKS[rnd(PARKS.length)].id, before = d;
    const op = rnd(4);
    try {
      if (op === 0) d = M.setVisited(d, park, true);
      else if (op === 1) d = M.setVisited(d, park, false);
      else {
        const cur = d.albums.find(a => a.park === park)?.photos || [];
        let list = cur.slice();
        if (op === 2) for (let k = rnd(3) + 1; k--;) list.splice(rnd(list.length + 1), 0, { image: M.newImagePath(park, new Set(d.albums.flatMap(a => a.photos.map(p => p.image))), (stamp++).toString(36)), caption: words[rnd(words.length)] + 'c', story: words[rnd(words.length)] });
        else { list = list.filter(() => rnd(3)); list.reverse(); }
        d = M.saveAlbum(d, park, list);
      }
    } catch (e) { assert.match(e.message, /has photos/); assert.equal(d, before); }
    const errs = M.validate(d, PARKS);
    assert.deepEqual(errs, [], `step ${step}`);
    for (const gone of M.droppedImages(before, d)) assert.ok(!JSON.stringify(d).includes(gone));
  }
  // the run must have actually exercised things
  assert.ok(d.albums.length > 10 && d.visited.length > 20, `albums ${d.albums.length}, visited ${d.visited.length}`);
  assert.ok(d.albums.some(a => a.photos.length > 3));
});

test('small: display copies sit under images/sm, never enlarge, and fall back to the original', () => {
  assert.equal(M.small('images/parks/zion.jpg'), 'images/sm/parks/zion.jpg');
  assert.equal(M.small('images/about.jpg'), 'images/sm/about.jpg');
  assert.equal(M.smallScale(1125, 2000), 800 / 1125); // portrait: 800 wide
  assert.equal(M.smallScale(2000, 1125), 1067 / 1125); // landscape: tall enough for a 3:4 card
  assert.equal(M.smallScale(666, 1182), 1);
  for (let i = 0; i < 200; i++) {
    const w = 100 + Math.random() * 3000, h = 100 + Math.random() * 3000, k = M.smallScale(w, h);
    assert.ok(k <= 1 && (k === 1 || (w * k >= 799.99 && h * k >= 1066.99)), [w, h, k]);
  }
  const el = {};
  M.useSmall(el, 'images/parks/zion.jpg');
  assert.equal(el.src, 'images/sm/parks/zion.jpg');
  el.onerror();
  assert.equal(el.src, 'images/parks/zion.jpg');
  assert.equal(el.onerror, null, 'falls back once, no loop');
});
