// Checks the real site files: nps.json, posts.json, images and page links. Run: node --test _tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import M from '../js/nps-model.js';
import PARKS from '../js/parks.js';

const ROOT = new URL('../', import.meta.url).pathname;
const read = f => readFileSync(ROOT + f);
const nps = JSON.parse(read('nps.json'));
const posts = JSON.parse(read('posts.json'));
const PAGES = ['index.html', 'work.html', 'about.html', 'photography.html', 'nps.html', 'admin.html'];

// A JPEG with no EXIF/XMP (APP1) segment, so no GPS or camera data
function cleanJpeg(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return 'not a JPEG';
  for (let i = 2; i < buf.length;) {
    const m = buf[i + 1];
    if (m === 0xda) return '';
    if (m === 0xe1) return 'has EXIF/XMP data';
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return 'no image data';
}

test('parks.js: 64 unique parks, all on the map', () => {
  assert.equal(PARKS.length, 64);
  assert.equal(new Set(PARKS.map(p => p.id)).size, 64);
  for (const p of PARKS) {
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.ok(p.name && p.state, p.id);
    assert.ok(p.x >= 0 && p.x <= 975 && p.y >= 0 && p.y <= 610, p.id);
  }
});

test('nps.json is valid and matches the trips so far', () => {
  assert.deepEqual(M.validate(nps, PARKS), []);
  const v = M.view(nps, PARKS);
  assert.equal(v.done, 37);
  assert.ok(v.albums.length >= 35 && v.photos >= 37);
  for (const id of ['great-smoky-mountains', 'mammoth-cave']) assert.ok(nps.visited.includes(id), id);
});

test('every park photo has a caption and a story of two or more sentences', () => {
  for (const a of nps.albums) for (const p of a.photos) {
    assert.ok(p.caption.length <= 60, `${p.image}: caption stays a one-liner`);
    assert.ok((p.story.match(/[.!?](\s|$)/g) || []).length >= 2, `${p.image}: story too short`);
  }
});

test('park images: each one exists, is used, and carries no hidden data', () => {
  const used = new Set(nps.albums.flatMap(a => a.photos.map(p => p.image)));
  for (const img of used) {
    assert.ok(existsSync(ROOT + img), `missing ${img}`);
    assert.equal(cleanJpeg(read(img)), '', img);
  }
  for (const f of readdirSync(ROOT + 'images/parks')) assert.ok(used.has('images/parks/' + f), `unused file images/parks/${f}`);
});

test('posts.json: valid posts with clean images', () => {
  assert.ok(Array.isArray(posts));
  for (const p of posts) {
    assert.match(p.image, /^images\/photos\/[\w.-]+\.jpg$/);
    assert.ok(existsSync(ROOT + p.image), p.image);
    assert.equal(cleanJpeg(read(p.image)), '', p.image);
    assert.ok(p.caption && p.caption.trim(), 'caption');
    if (p.date) assert.match(p.date, /^\d{4}-\d{2}-\d{2}$/);
  }
  for (const img of ['images/home.jpg', 'images/work.jpg', 'images/about.jpg', 'images/nps-me.jpg']) assert.equal(cleanJpeg(read(img)), '', img);
});

// Width and height from a JPEG's frame header
function jpegSize(buf) {
  for (let i = 2; i < buf.length;) {
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + buf.readUInt16BE(i + 2);
  }
}

test('display copies: every grid and carousel photo has one, no bigger than needed, clean', () => {
  const shown = [...nps.albums.flatMap(a => a.photos.map(p => p.image)), ...posts.map(p => p.image), 'images/about.jpg', 'images/parks/rocky-mountain.jpg', 'images/parks/arches.jpg'];
  for (const img of new Set(shown)) {
    const sm = M.small(img);
    assert.ok(existsSync(ROOT + sm), `missing display copy ${sm}`);
    const a = read(img), b = read(sm);
    assert.equal(cleanJpeg(b), '', sm);
    assert.ok(b.length <= a.length, `${sm} is bigger than the original`);
    const [w, h] = jpegSize(a), [sw, sh] = jpegSize(b), k = M.smallScale(w, h);
    assert.ok(Math.abs(sw - w * k) <= 1 && Math.abs(sh - h * k) <= 1 || (sw === w && sh === h), `${sm}: ${sw}x${sh} from ${w}x${h}`);
  }
  for (const dir of ['parks', 'photos']) for (const f of readdirSync(ROOT + 'images/sm/' + dir)) assert.ok(existsSync(ROOT + `images/${dir}/${f}`), `copy without an original: images/sm/${dir}/${f}`);
});

test('pages: one asset version everywhere, and every local file they link exists', () => {
  const versions = new Set();
  for (const page of PAGES) {
    const html = read(page).toString();
    for (const [, url] of html.matchAll(/(?:src|href)="([^"#:]+?)"/g)) {
      if (url.startsWith('/') || url.startsWith('mailto')) continue;
      const [file, query] = url.split('?');
      assert.ok(existsSync(ROOT + file), `${page} links missing ${file}`);
      if (/\.(css|js)$/.test(file)) { assert.match(query || '', /^v=\d+$/, `${page}: ${file} has no ?v=`); versions.add(query); }
    }
    assert.doesNotMatch(html, /nps-data\.js/, `${page} still loads the old data file`);
  }
  assert.equal(versions.size, 1, `mixed versions: ${[...versions]}`);
});
