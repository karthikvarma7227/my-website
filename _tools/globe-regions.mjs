// Builds js/globe-regions.json once: US and India state outlines, so the About globe can light up the states I've been to.
// Natural Earth 1:10m admin-1, public domain. Run in a scratch folder with mapshaper@0.6 installed and
// ne_10m_admin_1_states_provinces.geojson downloaded from https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
// then: node globe-regions.mjs <site folder>
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = process.argv[2];
execFileSync('node_modules/.bin/mapshaper', ['ne_10m_admin_1_states_provinces.geojson', '-filter', '["USA","IND"].indexOf(adm0_a3) > -1',
  '-simplify', '15%', 'keep-shapes', '-filter-fields', 'name', '-o', 'precision=0.01', 'r.json', 'format=geojson'], { stdio: ['ignore', 'ignore', 'inherit'] });

// Each state: its name and its outline rings, each ring a flat list of [lat*100, lon*100, ...] whole numbers
const regions = JSON.parse(readFileSync('r.json')).features.map(f => ({
  n: f.properties.name,
  r: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flat()
    .map(ring => ring.flatMap(([lon, lat]) => [Math.round(lat * 100), Math.round(lon * 100)]))
}));
const out = JSON.stringify(regions);
writeFileSync(SITE + '/js/globe-regions.json', out);
console.log(`${regions.length} states, ${(out.length / 1024).toFixed(1)} KB`);
