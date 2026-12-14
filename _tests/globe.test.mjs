// The About page globe: its state outlines (js/globe-regions.json) and its lat/lon math (js/globe.js). Run: node --test _tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url).pathname;
const REGIONS = JSON.parse(readFileSync(ROOT + 'js/globe-regions.json'));

test('globe regions: US and India states, small, in range', () => {
  assert.ok(readFileSync(ROOT + 'js/globe-regions.json').length < 160 * 1024);
  const names = new Set(REGIONS.map(r => r.n));
  for (const n of ['Texas', 'Delaware', 'California', 'Punjab', 'Telangana', 'Andhra Pradesh']) assert.ok(names.has(n), n);
  for (const { n, r } of REGIONS) for (const ring of r) {
    assert.ok(ring.length >= 8 && ring.length % 2 === 0, n);
    for (let i = 0; i < ring.length; i += 2) assert.ok(Math.abs(ring[i]) <= 9000 && Math.abs(ring[i + 1]) <= 18000, n);
  }
});

test('globe regions: each place lights up the state it is in', async () => {
  const { regionOf } = await import('../js/globe.js');
  const cases = { Texas: [32.78, -96.8], Delaware: [39.68, -75.75], Punjab: [31.22, 75.77], Telangana: [17.39, 78.49], California: [37.77, -122.42], Hawaii: [21.31, -157.86] };
  for (const [name, [lat, lon]] of Object.entries(cases)) assert.equal(regionOf(lat, lon, REGIONS)?.n, name);
  for (const [lat, lon] of [[48.86, 2.35], [0, -140], [43.65, -79.38]]) assert.equal(regionOf(lat, lon, REGIONS), undefined, 'outside the US and India');
});

test('globe math: lat/lon to a point and back', async () => {
  const { toXYZ, facing } = await import('../js/globe.js');
  for (const [lat, lon] of [[32.78, -96.8], [31.22, 75.77], [0, 0], [-33.9, 151.2], [70, 179.9]]) {
    const v = toXYZ(lat, lon, 250);
    assert.ok(Math.abs(v.length() - 250) < 1e-9);
    const [a, b] = facing(v);
    assert.ok(Math.abs(a - lat) < 1e-9 && Math.abs(b - lon) < 1e-9, [lat, lon, a, b]);
  }
  // The texture's 0,0 (Gulf of Guinea) faces +z, north is +y, east of it is +x
  const o = toXYZ(0, 0, 1), n = toXYZ(10, 0, 1), e = toXYZ(0, 10, 1);
  assert.ok(Math.abs(o.z - 1) < 1e-9 && n.y > 0 && e.x > 0);
});

test('places.json: real cities with sensible coordinates, no repeats', () => {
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
});
