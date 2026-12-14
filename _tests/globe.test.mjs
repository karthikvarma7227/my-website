// The About page globe: its baked data (js/globe-data.js) and its math (js/globe.js). Run: node --test _tests/
// Written before js/globe.js exists: the math tests fail until it is built.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import GLOBE from '../js/globe-data.js';
import PARKS from '../js/parks.js';

const ROOT = new URL('../', import.meta.url).pathname;
const nps = JSON.parse(readFileSync(ROOT + 'nps.json'));
const dots = [];
for (let i = 0; i < GLOBE.dots.length; i += 2) dots.push([GLOBE.dots[i] / 10, GLOBE.dots[i + 1] / 10]);
const rad = d => d * Math.PI / 180;
// Great-circle distance in degrees
const apart = ([a, b], [c, d]) => Math.acos(Math.min(1, Math.sin(rad(a)) * Math.sin(rad(c)) + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.cos(rad(b - d)))) * 180 / Math.PI;
const near = (p, deg) => dots.some(d => apart(d, p) <= deg);

test('globe data: land dots in range, small enough to load fast', () => {
  assert.ok(dots.length > 1500 && dots.length < 4000, dots.length);
  for (const [lat, lon] of dots) assert.ok(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180, [lat, lon]);
  assert.ok(readFileSync(ROOT + 'js/globe-data.js').length < 40 * 1024);
});

test('globe data: dots sit on land, not in the ocean', () => {
  for (const [name, p] of Object.entries({ Dallas: [32.8, -96.8], Delhi: [28.6, 77.2], Paris: [48.9, 2.4], Nairobi: [-1.3, 36.8], 'São Paulo': [-23.5, -46.6], Sydney: [-33.9, 151.2] }))
    assert.ok(near(p, 3), name + ' should have a land dot nearby');
  for (const [name, p] of Object.entries({ 'mid Pacific': [0, -140], 'mid Atlantic': [30, -40], 'Indian Ocean': [-30, 80] }))
    assert.ok(!near(p, 4), name + ' should be empty');
});

test('globe data: every park has coordinates, and visited ones match the map', () => {
  assert.deepEqual(Object.keys(GLOBE.parks).sort(), PARKS.map(p => p.id).sort());
  for (const id of nps.visited) {
    const [lat, lon] = GLOBE.parks[id];
    assert.ok(lat > -20 && lat < 72 && lon > -180 && lon < -60, id);
  }
});

test('globe math: a point turned to face you lands in the middle, the far side is hidden', async () => {
  assert.ok(existsSync(ROOT + 'js/globe.js'), 'js/globe.js is not built yet');
  const { default: G } = await import('../js/globe.js');
  for (const [lat, lon] of [[32.8, -96.8], [-14.25, -170.68], [67.78, -153.3], [0, 0]]) {
    const [yaw, tilt] = G.facing(lat, lon);
    const [x, y, z] = G.project(lat, lon, yaw, tilt);
    assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9 && Math.abs(z - 1) < 1e-9, [lat, lon, x, y, z]);
    const [, , zBack] = G.project(-lat, lon + 180, yaw, tilt);
    assert.ok(zBack < -0.99, 'antipode should face away');
  }
  // North is up and east is right when facing the equator
  const [yaw, tilt] = G.facing(0, 0);
  assert.ok(G.project(10, 0, yaw, tilt)[1] < 0, 'north is up');
  assert.ok(G.project(0, 10, yaw, tilt)[0] > 0, 'east is right');
  // Every projected point stays on the unit sphere
  for (let i = 0; i < 500; i++) {
    const p = G.project(Math.random() * 180 - 90, Math.random() * 360 - 180, Math.random() * 7, Math.random() - .5);
    assert.ok(Math.abs(Math.hypot(...p) - 1) < 1e-9);
  }
});

test('globe data: India and the USA are the bold dots, nowhere else', () => {
  const bold = new Set(GLOBE.focus);
  const boldNear = (p, deg) => GLOBE.focus.some(i => apart(dots[i], p) <= deg);
  for (const [name, p] of Object.entries({ Delhi: [28.6, 77.2], Bengaluru: [13, 77.6], Dallas: [32.8, -96.8], Chicago: [41.9, -87.6], Anchorage: [61.2, -149.9] }))
    assert.ok(boldNear(p, 3), name + ' should have a bold dot nearby');
  for (const [name, p] of Object.entries({ Paris: [48.9, 2.4], Beijing: [39.9, 116.4], 'Mexico City': [19.4, -99.1], Karachi: [24.9, 67], Edmonton: [53.5, -113.5] }))
    assert.ok(!boldNear(p, 1.5), name + ' should not be bold');
  assert.ok(bold.size > 500 && bold.size < dots.length / 2, bold.size); // denser on purpose, but still not most of the globe
});

test('globe math: the tour always turns east, by less than a full turn', async () => {
  const { default: G } = await import('../js/globe.js');
  for (const yaw of [-20, -7, -1, 0, 1.7, 3, 9, 30])
    for (const lon of [-98, 79, 0, 180, -180]) {
      const t = G.eastTo(yaw, lon);
      assert.ok(t <= yaw && t > yaw - 2 * Math.PI, [yaw, lon, t]);
      assert.ok(Math.abs(G.project(0, lon, t, 0)[0]) < 1e-9, 'faces lon ' + lon);
    }
});

test('places.json: real cities with sensible coordinates, no repeats, Dallas is home', () => {
  const places = JSON.parse(readFileSync(ROOT + 'places.json'));
  assert.ok(Array.isArray(places) && places.length);
  const keys = new Set();
  for (const p of places) {
    assert.ok(typeof p.name === 'string' && p.name && typeof p.country === 'string', JSON.stringify(p));
    assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, p.name);
    const key = [p.name, p.region, p.country].join('|');
    assert.ok(!keys.has(key), 'repeated ' + key);
    keys.add(key);
  }
  assert.deepEqual(places.filter(p => /home/i.test(p.note || '')).map(p => p.name), ['Dallas']);
});
