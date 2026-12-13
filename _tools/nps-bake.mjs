// Builds the NPS page data once: images/us-map.svg (state shapes) and js/nps-data.js (64 parks with map positions + photos).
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

const VISITED = new Set(['acadia', 'arches', 'badlands', 'biscayne', 'black-canyon', 'bryce-canyon', 'canyonlands',
  'capitol-reef', 'carlsbad-caverns', 'channel-islands', 'crater-lake', 'death-valley', 'everglades', 'grand-canyon',
  'grand-teton', 'great-sand-dunes', 'great-smoky-mountains', 'guadalupe-mountains', 'hot-springs', 'joshua-tree',
  'kings-canyon', 'lassen', 'mammoth-cave', 'new-river-gorge', 'petrified-forest', 'pinnacles', 'redwood',
  'rocky-mountain', 'saguaro', 'sequoia', 'shenandoah', 'theodore-roosevelt', 'white-sands', 'wind-cave',
  'yellowstone', 'yosemite', 'zion']);

// Territories that the Albers USA projection leaves out get a spot in the bottom corners, labeled in the map.
const MANUAL = { 'american-samoa': [372, 586], 'virgin-islands': [930, 560] };

// [photo id, park id, caption, story, credit?] — the order the page shows them in
const PHOTOS = [
  ['rocky-mountain', 'rocky-mountain', 'Dream Lake, with a hint of rainbow', 'Dream Lake sits right below Hallett Peak. Look closely at the cliff on the left for the rainbow.'],
  ['black-canyon', 'black-canyon', 'Straight down to the river', 'Some of the steepest cliffs in North America drop more than 2,000 feet to the Gunnison River.'],
  ['arches', 'arches', 'Delicate Arch and the moon', 'Delicate Arch is about 52 feet tall, the best known of the park’s 2,000+ arches.'],
  ['yosemite', 'yosemite', 'El Capitan and Half Dome', 'El Capitan on the left and Half Dome in the distance, above a valley full of pines.'],
  ['badlands', 'badlands', 'Ridges for miles', 'The Badlands erode about an inch a year, so these ridges are always changing.'],
  ['theodore-roosevelt', 'theodore-roosevelt', 'Wild horse in the sagebrush', 'Wild horses still roam the park’s South Unit.'],
  ['crater-lake', 'crater-lake', 'The Milky Way', 'Far from city lights, the Milky Way fills the sky over the pines.'],
  ['new-river-gorge', 'new-river-gorge', 'The New River Gorge Bridge', 'The bridge crosses the gorge about 876 feet above the New River.'],
  ['acadia', 'acadia', 'First light, moon still up', 'Dawn on the Maine coast, with fog over the water and the moon still in the sky.'],
  ['yellowstone', 'yellowstone', 'Upper Falls of the Yellowstone', 'The Upper Falls drops about 109 feet, with Chittenden Bridge crossing the river above it.'],
  ['great-sand-dunes', 'great-sand-dunes', 'Can you spot the hiker?', 'These are the tallest dunes in North America, about 750 feet high. The hiker on the right shows the scale.'],
  ['redwood-fern-canyon', 'redwood', 'Fern Canyon', 'Walls of ferns up to 50 feet high line this narrow canyon.'],
  ['shenandoah', 'shenandoah', 'Taking in the Blue Ridge', 'A break on the trail, looking out over ridge after ridge of the Blue Ridge Mountains.'],
  ['hot-springs', 'hot-springs', 'Stained glass over the bathhouse', 'The Fordyce Bathhouse on Bathhouse Row, where people once came to soak in the springs.'],
  ['bryce-canyon', 'bryce-canyon', 'Natural Bridge', 'Despite the name, Natural Bridge is an arch, shaped by wind, rain and frost.'],
  ['zion', 'zion', 'Clouds over the cliffs', 'Zion’s sandstone cliffs rise about 2,000 feet above the canyon floor.'],
  ['petrified-forest', 'petrified-forest', 'Logs turned to stone', 'These logs are more than 200 million years old and have turned to quartz.'],
  ['saguaro', 'saguaro', 'Arms up', 'Saguaros can live for more than 150 years and grow for decades before their first arm appears.'],
  ['capitol-reef', 'capitol-reef', 'Chimney Rock', 'A tower of red rock rising above the desert, right off the highway.'],
  ['canyonlands', 'canyonlands', 'Canyons all the way down', 'The Colorado and Green rivers carved this maze of canyons, layer by layer.'],
  ['pinnacles', 'pinnacles', 'Rock spires in the sun', 'These spires are what’s left of an ancient volcano that the San Andreas Fault carried about 195 miles.'],
  ['joshua-tree', 'joshua-tree', 'The namesake', 'Joshua trees aren’t really trees. They’re a kind of yucca.'],
  ['grand-teton', 'grand-teton', 'Peaks across the lake', 'The Teton Range rises straight out of the valley, with no foothills in front of it.'],
  ['grand-canyon', 'grand-canyon', 'Layers on layers', 'The canyon is about a mile deep. Each band of color is a different layer of rock.'],
  ['channel-islands', 'channel-islands', 'A lone sailboat in the cove', 'The Channel Islands are sometimes called the Galápagos of North America.'],
  ['death-valley', 'death-valley', 'Salt flats from above', 'The salt flats of Badwater Basin, the lowest point in North America at 282 feet below sea level.'],
  ['kings-canyon', 'kings-canyon', 'Sun over the ridges', 'Kings Canyon has some of the deepest canyons in the country.'],
  ['sequoia', 'sequoia', 'Looking up at the giants', 'Giant sequoias are the largest trees on Earth by volume.'],
  ['lassen', 'lassen', 'Snow on the summit', 'Lassen Volcanic is one of the few places in the world with all four types of volcanoes.'],
  ['guadalupe-mountains', 'guadalupe-mountains', 'El Capitan of Texas', 'El Capitan is part of a fossil reef from an ancient sea that once covered this area.'],
  ['carlsbad-caverns', 'carlsbad-caverns', 'Curtains of stone', 'Formations like these grow drop by drop, over thousands of years.'],
  ['carlsbad-caverns-2', 'carlsbad-caverns', 'Carved by dripping water', 'The park protects more than 119 known caves.'],
  ['wind-cave', 'wind-cave', 'Down into Wind Cave', 'Wind Cave is one of the longest caves in the world and is known for its honeycomb-like boxwork.'],
  ['white-sands', 'white-sands', 'Sunset over the dunes', 'The world’s largest gypsum dune field, glowing at sunset.'],
  ['redwood-meadow', 'redwood', 'Meadow below the hills', 'Open meadows break up the forest here.'],
  ['everglades', 'everglades', 'Lily pads and storm clouds', 'The Everglades is the largest subtropical wilderness in the United States.'],
  ['biscayne', 'biscayne', 'Sunset over Biscayne Bay', 'About 95% of Biscayne National Park is water.', 'Photo: National Park Service (public domain)'],
];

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
  return { id, name, state, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, visited: VISITED.has(id) };
});
const ids = new Set(parks.map(p => p.id));
const photos = PHOTOS.map(([id, park, caption, story, credit]) => {
  if (!ids.has(park) || !VISITED.has(park)) throw new Error(`photo ${id}: bad park ${park}`);
  return { id, park, image: `images/parks/${id}.jpg`, caption, story, ...(credit && { credit }) };
});

// Self-checks: the counts the page promises
if (parks.length !== 64) throw new Error(`expected 64 parks, got ${parks.length}`);
if (parks.filter(p => p.visited).length !== 37) throw new Error('expected 37 visited');
if ([...VISITED].some(v => !ids.has(v))) throw new Error('visited id not in park list');
if (new Set(photos.map(p => p.id)).size !== photos.length) throw new Error('duplicate photo id');
if (parks.some(p => p.x < 0 || p.x > W || p.y < 0 || p.y > H)) throw new Error('park off the map');

writeFileSync(`${SITE}/js/nps-data.js`, `// Generated by _tools/nps-bake.mjs; edit the lists there and rerun it, not here.\nconst NPS = ${JSON.stringify({ parks, photos })};\n`);
console.log(`map ${(svg.length / 1024).toFixed(0)} KB, ${parks.length} parks, ${photos.length} photos`);
