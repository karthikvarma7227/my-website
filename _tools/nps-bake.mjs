// Builds the NPS map once: images/us-map.svg (state shapes) and js/parks.js (all 64 parks with map positions).
// Which parks are visited and their photos live in nps.json, edited from the admin page.
// Run: npm i us-atlas@3 d3-geo@3 topojson-client@3 in a scratch folder, copy this file there, then: node nps-bake.mjs <site folder>
import { readFileSync, writeFileSync } from 'node:fs';
import { geoAlbersUsa, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';

const SITE = process.argv[2];
const W = 975, H = 610;

// [id, name, state, lat, lon] — all 64 U.S. national parks (Chiricahua became the 64th in Oct 2026)
const PARKS = [
  ['acadia', 'Acadia', 'Maine', 44.35, -68.21],
  ['american-samoa', 'National Park of American Samoa', 'American Samoa', -14.25, -170.68],
  ['arches', 'Arches', 'Utah', 38.68, -109.57],
  ['badlands', 'Badlands', 'South Dakota', 43.75, -102.5],
  ['big-bend', 'Big Bend', 'Texas', 29.25, -103.25],
  ['biscayne', 'Biscayne', 'Florida', 25.65, -80.08],
  ['black-canyon', 'Black Canyon of the Gunnison', 'Colorado', 38.57, -107.72],
  ['bryce-canyon', 'Bryce Canyon', 'Utah', 37.57, -112.18],
  ['canyonlands', 'Canyonlands', 'Utah', 38.2, -109.93],
  ['capitol-reef', 'Capitol Reef', 'Utah', 38.2, -111.17],
  ['carlsbad-caverns', 'Carlsbad Caverns', 'New Mexico', 32.17, -104.44],
  ['channel-islands', 'Channel Islands', 'California', 34.01, -119.42],
  ['chiricahua', 'Chiricahua', 'Arizona', 32.01, -109.35],
  ['congaree', 'Congaree', 'South Carolina', 33.78, -80.78],
  ['crater-lake', 'Crater Lake', 'Oregon', 42.94, -122.1],
  ['cuyahoga-valley', 'Cuyahoga Valley', 'Ohio', 41.24, -81.55],
  ['death-valley', 'Death Valley', 'California', 36.24, -116.82],
  ['denali', 'Denali', 'Alaska', 63.33, -150.5],
  ['dry-tortugas', 'Dry Tortugas', 'Florida', 24.63, -82.87],
  ['everglades', 'Everglades', 'Florida', 25.32, -80.93],
  ['gates-of-the-arctic', 'Gates of the Arctic', 'Alaska', 67.78, -153.3],
  ['gateway-arch', 'Gateway Arch', 'Missouri', 38.63, -90.19],
  ['glacier', 'Glacier', 'Montana', 48.8, -114.0],
  ['glacier-bay', 'Glacier Bay', 'Alaska', 58.5, -137.0],
  ['grand-canyon', 'Grand Canyon', 'Arizona', 36.06, -112.14],
  ['grand-teton', 'Grand Teton', 'Wyoming', 43.73, -110.8],
  ['great-basin', 'Great Basin', 'Nevada', 38.98, -114.3],
  ['great-sand-dunes', 'Great Sand Dunes', 'Colorado', 37.73, -105.51],
  ['great-smoky-mountains', 'Great Smoky Mountains', 'Tennessee & North Carolina', 35.68, -83.53],
  ['guadalupe-mountains', 'Guadalupe Mountains', 'Texas', 31.92, -104.87],
  ['haleakala', 'Haleakalā', 'Hawaii', 20.72, -156.17],
  ['hawaii-volcanoes', 'Hawaiʻi Volcanoes', 'Hawaii', 19.38, -155.2],
  ['hot-springs', 'Hot Springs', 'Arkansas', 34.51, -93.05],
  ['indiana-dunes', 'Indiana Dunes', 'Indiana', 41.65, -87.05],
  ['isle-royale', 'Isle Royale', 'Michigan', 48.1, -88.55],
  ['joshua-tree', 'Joshua Tree', 'California', 33.79, -115.9],
  ['katmai', 'Katmai', 'Alaska', 58.5, -155.0],
  ['kenai-fjords', 'Kenai Fjords', 'Alaska', 59.92, -149.65],
  ['kings-canyon', 'Kings Canyon', 'California', 36.8, -118.55],
  ['kobuk-valley', 'Kobuk Valley', 'Alaska', 67.55, -159.28],
  ['lake-clark', 'Lake Clark', 'Alaska', 60.97, -153.42],
  ['lassen', 'Lassen Volcanic', 'California', 40.49, -121.51],
  ['mammoth-cave', 'Mammoth Cave', 'Kentucky', 37.18, -86.1],
  ['mesa-verde', 'Mesa Verde', 'Colorado', 37.18, -108.49],
  ['mount-rainier', 'Mount Rainier', 'Washington', 46.85, -121.75],
  ['new-river-gorge', 'New River Gorge', 'West Virginia', 38.07, -81.08],
  ['north-cascades', 'North Cascades', 'Washington', 48.7, -121.2],
  ['olympic', 'Olympic', 'Washington', 47.97, -123.5],
  ['petrified-forest', 'Petrified Forest', 'Arizona', 35.07, -109.78],
  ['pinnacles', 'Pinnacles', 'California', 36.48, -121.16],
  ['redwood', 'Redwood', 'California', 41.3, -124.0],
  ['rocky-mountain', 'Rocky Mountain', 'Colorado', 40.4, -105.58],
  ['saguaro', 'Saguaro', 'Arizona', 32.25, -110.5],
  ['sequoia', 'Sequoia', 'California', 36.43, -118.68],
  ['shenandoah', 'Shenandoah', 'Virginia', 38.53, -78.35],
  ['theodore-roosevelt', 'Theodore Roosevelt', 'North Dakota', 46.97, -103.45],
  ['virgin-islands', 'Virgin Islands', 'U.S. Virgin Islands', 18.33, -64.73],
  ['voyageurs', 'Voyageurs', 'Minnesota', 48.5, -92.88],
  ['white-sands', 'White Sands', 'New Mexico', 32.78, -106.17],
  ['wind-cave', 'Wind Cave', 'South Dakota', 43.57, -103.48],
  ['wrangell-st-elias', 'Wrangell–St. Elias', 'Alaska', 61.0, -142.0],
  ['yellowstone', 'Yellowstone', 'Wyoming, Montana & Idaho', 44.6, -110.5],
  ['yosemite', 'Yosemite', 'California', 37.83, -119.5],
  ['zion', 'Zion', 'Utah', 37.3, -113.05],
];


// Territories that the Albers USA projection leaves out get a spot in the bottom corners, labeled in the map.
const MANUAL = { 'american-samoa': [372, 586], 'virgin-islands': [930, 560] };


const us = JSON.parse(readFileSync(new URL('./node_modules/us-atlas/states-albers-10m.json', import.meta.url)));
const path = geoPath().digits(1); // the file is already projected to 975×610
const proj = geoAlbersUsa().scale(1300).translate([487.5, 305]); // the projection us-atlas used

const land = path(feature(us, us.objects.states));
const borders = path(mesh(us, us.objects.states, (a, b) => a !== b));
const label = (x, y, t) => `<text x="${x}" y="${y}" text-anchor="middle">${t}</text>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
<path d="${land}" fill="#e7e4dc"/>
<path d="${borders}" fill="none" stroke="#fbfaf7" stroke-width="1.2" stroke-linejoin="round"/>
<g font-family="system-ui, sans-serif" font-size="11" fill="#8a8d94">${label(372, 604, 'American Samoa')}${label(930, 578, 'Virgin Islands')}</g>
</svg>\n`;
writeFileSync(`${SITE}/images/us-map.svg`, svg);

const parks = PARKS.map(([id, name, state, lat, lon]) => {
  const [x, y] = MANUAL[id] ?? proj([lon, lat]) ?? [];
  if (x == null) throw new Error(`no map position for ${id}`);
  return { id, name, state, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
});

// Self-checks: the counts the page promises
if (parks.length !== 64) throw new Error(`expected 64 parks, got ${parks.length}`);
if (new Set(parks.map(p => p.id)).size !== parks.length) throw new Error('duplicate park id');
if (parks.some(p => p.x < 0 || p.x > W || p.y < 0 || p.y > H)) throw new Error('park off the map');

writeFileSync(`${SITE}/js/parks.js`, `// Generated by _tools/nps-bake.mjs; edit the list there and rerun it, not here.
var PARKS = ${JSON.stringify(parks)};
if (typeof module === 'object') module.exports = PARKS;
`);
console.log(`map ${(svg.length / 1024).toFixed(0)} KB, ${parks.length} parks`);