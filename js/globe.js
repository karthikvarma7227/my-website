// The About page globe: a cinematic Earth (daylight on the face, night and city lights round the edge) you can spin and zoom.
// Each place in places.json is a small white dot (a little bigger as you zoom in); click or tap one to fly to it. The US or Indian state it is in is softly
// highlighted (a faint dot matrix with a glowing edge), so "Dallas, Texas" reads at a glance.
// Loaded as a module only when the globe is about to scroll into view (see about.html).
import { WebGLRenderer, Scene, PerspectiveCamera, SphereGeometry, Mesh, MeshBasicMaterial, ShaderMaterial, BackSide,
  AdditiveBlending, TextureLoader, SRGBColorSpace, Color, Sprite, SpriteMaterial, CanvasTexture, Vector3 } from './vendor/three/three.module.min.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const R = 100, HOME = 400; // globe radius; resting camera distance
const STOPS = [[39, -98], [22, 79]]; // the USA, then India
const WHITE = [255, 255, 255];

// lat/lon in degrees to a point at distance r from the centre (same layout as the texture on the sphere below)
export function toXYZ(lat, lon, r = R) {
  const phi = (90 - lat) * Math.PI / 180, th = (90 - lon) * Math.PI / 180;
  return new Vector3(r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}
// The [lat, lon] under a point (the inverse of toXYZ)
export function facing(v) {
  const n = v.clone().normalize(), lon = 90 - Math.atan2(n.z, n.x) * 180 / Math.PI;
  return [Math.asin(n.y) * 180 / Math.PI, ((lon + 540) % 360) - 180];
}
// The state (from js/globe-regions.json) a point falls in, or undefined: even-odd ray test over all its rings
export function regionOf(lat, lon, regions) {
  lat *= 100; lon *= 100;
  return regions.find(({ r }) => {
    let inside = false;
    for (const ring of r) for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [ay, ax, by, bx] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
      if ((ay > lat) !== (by > lat) && lon < ax + (lat - ay) * (bx - ax) / (by - ay)) inside = !inside;
    }
    return inside;
  });
}
const fade = (d, far, near) => Math.min(1, Math.max(0, (far - d) / (far - near))); // 0 farther than `far`, 1 nearer than `near`
const ease = k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
const rgba = a => `rgba(${WHITE},${a})`;

function canvasTexture(c) { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t; }
// A place: a white dot with a faint dark edge, so it still shows on snow and desert
function dotTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d');
  x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 6;
  x.beginPath(); x.arc(32, 32, 20, 0, 7); x.fillStyle = '#fff'; x.fill();
  return canvasTexture(c);
}

// A visited state as a dot matrix with a glowing edge, painted on a piece of sphere that covers only that state, so it stays sharp up close
function regionGlow({ r }) {
  let s = 90, n = -90, w = 180, e = -180;
  for (const ring of r) for (let i = 0; i < ring.length; i += 2) {
    s = Math.min(s, ring[i] / 100); n = Math.max(n, ring[i] / 100); w = Math.min(w, ring[i + 1] / 100); e = Math.max(e, ring[i + 1] / 100);
  }
  if (e - w > 180) return null; // shortcut: a state across the date line (western Alaska) gets no glow; split its rings if a place there is added
  const pad = .6; s -= pad; n += pad; w -= pad; e += pad;
  const ppd = Math.min(64, 2048 / Math.max(e - w, n - s)); // canvas pixels per degree
  const c = Object.assign(document.createElement('canvas'), { width: Math.ceil((e - w) * ppd), height: Math.ceil((n - s) * ppd) }), x = c.getContext('2d');
  const outline = () => {
    x.beginPath();
    for (const ring of r) for (let i = 0; i < ring.length; i += 2) x[i ? 'lineTo' : 'moveTo']((ring[i + 1] / 100 - w) * ppd, (n - ring[i] / 100) * ppd);
  };
  outline(); x.save(); x.clip('evenodd');
  x.fillStyle = rgba(.05); x.fillRect(0, 0, c.width, c.height);
  const step = Math.max(5, ppd * .13), dot = step * .2; // the dot matrix
  x.fillStyle = rgba(.5);
  for (let py = step / 2; py < c.height; py += step) for (let px = step / 2; px < c.width; px += step) { x.beginPath(); x.arc(px, py, dot, 0, 7); x.fill(); }
  x.restore();
  outline(); x.lineJoin = 'round'; x.strokeStyle = rgba(.9); x.lineWidth = 1.4; x.shadowColor = rgba(.8); x.shadowBlur = 10;
  x.stroke(); x.stroke(); // twice for a stronger glow
  const D = Math.PI / 180;
  const m = new Mesh(new SphereGeometry(R * 1.002, Math.ceil(e - w) + 2, Math.ceil(n - s) + 2, (w + 180) * D, (e - w) * D, (90 - n) * D, (n - s) * D),
    new MeshBasicMaterial({ map: canvasTexture(c), transparent: true, blending: AdditiveBlending, depthWrite: false }));
  m.rotation.y = -Math.PI / 2; // same as the Earth
  return m;
}

export function mount(el, { places = [], calm = false } = {}) {
  let dirty = 2; // frames left to draw; the globe only redraws when something changed
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  el.append(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(36, 1, 1, 3000);
  camera.position.copy(toXYZ(...STOPS[0], calm ? HOME : HOME * 1.35)); // starts pulled back, then eases in

  // The Earth: daylight from the upper left, so the right edge rolls into night and city lights; a sheen on the oceans, a blue rim
  const loader = new TextureLoader(), tex = (url, done) => Object.assign(loader.load(url, done), { colorSpace: SRGBColorSpace, anisotropy: renderer.capabilities.getMaxAnisotropy() });
  const earth = new Mesh(new SphereGeometry(R, 128, 96), new ShaderMaterial({
    uniforms: { day: { value: tex('images/globe/earth.webp', () => { el.dataset.ready = '1'; dirty = 2; }) },
      night: { value: tex('images/globe/earth-night.webp', () => { dirty = 2; }) }, sun: { value: new Vector3() } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() { vUv = uv; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vV = -p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform sampler2D day; uniform sampler2D night; uniform vec3 sun; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV), d = texture2D(day, vUv).rgb;
        float l = dot(n, sun), lit = smoothstep(-.06, .2, l);
        vec3 dayCol = d * (.1 + 1.75 * max(l, 0.0));
        vec3 nightCol = d * .03 + pow(texture2D(night, vUv).rgb, vec3(1.3)) * vec3(1.0, .78, .5) * 1.8;
        vec3 col = mix(nightCol, dayCol, lit);
        float ocean = smoothstep(.01, .08, d.b - d.r);
        col += pow(max(dot(reflect(-sun, n), v), 0.0), 40.0) * ocean * .22 * lit * vec3(.85, .92, 1.0);
        col += pow(1.0 - max(dot(n, v), 0.0), 4.0) * vec3(.25, .5, 1.0) * (.06 + .4 * lit);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  earth.rotation.y = -Math.PI / 2; // lines the texture up with toXYZ
  const SUN_FAR = new Vector3(-.84, .34, .44).normalize(), SUN_NEAR = new Vector3(-.35, .3, 1).normalize(); // zoomed in, light from the front
  scene.add(earth);

  // Atmosphere: a thin glow just outside the edge, fading to nothing (we see this sphere's far inside)
  scene.add(new Mesh(new SphereGeometry(R * 1.13, 64, 48), new ShaderMaterial({
    side: BackSide, blending: AdditiveBlending, transparent: true, depthWrite: false, uniforms: { color: { value: new Color(0x5fa8ff) } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 color; varying vec3 vN; varying vec3 vP; void main(){ float i = pow(max(0.0, dot(normalize(vP), vN)), 3.0) * 2.2; gl_FragColor = vec4(color, i); }'
  })));

  // A dot per place: the same size on screen at any zoom, hidden when it goes round the back
  places = places.filter(p => Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180);
  const dotTex = dotTexture();
  const pins = places.map(p => {
    const at = toXYZ(p.lat, p.lon, R * 1.003);
    const dot = Object.assign(new Sprite(new SpriteMaterial({ map: dotTex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false })), { renderOrder: 3 });
    dot.position.copy(at);
    scene.add(dot);
    return { p, at, dir: at.clone().normalize(), dot };
  });
  el.dataset.places = pins.length;

  // Softly highlight the states I've been to (US and India); places elsewhere get just their dot
  const glows = [];
  fetch('js/globe-regions.json').then(r => r.json()).then(regions => {
    for (const reg of new Set(places.map(p => regionOf(p.lat, p.lon, regions)).filter(Boolean))) {
      const m = regionGlow(reg);
      if (m) { scene.add(m); glows.push(m); }
    }
    el.dataset.regions = glows.length;
    dirty = 2;
  }).catch(() => {});

  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: .07, enablePan: false, minDistance: R * 1.45, maxDistance: HOME, zoomSpeed: .7 });
  renderer.domElement.style.touchAction = 'pan-y'; // on phones one finger up/down still scrolls the page; sideways spins, pinch zooms

  // The mouse wheel zooms only after you click the globe (or hold Ctrl/Cmd), so scrolling down the page never gets stuck on it
  let wheelOn = false;
  el.addEventListener('pointerdown', () => { wheelOn = true; });
  el.addEventListener('pointerleave', () => { wheelOn = false; });
  el.addEventListener('wheel', e => { if (!wheelOn && !e.ctrlKey && !e.metaKey) e.stopPropagation(); }, { capture: true });

  // Flights: glide to a place, pulling back on long hops and swooping in at the end
  let flight = null, touched = calm, stop = 0, timer = 0, started = false;
  function fly([lat, lon], d1, ms) {
    const from = camera.position.clone().normalize(), to = toXYZ(lat, lon, 1), d0 = camera.position.length();
    flight = { from, to, d0, d1, ms, t0: performance.now(), arc: d0 * .22 * from.angleTo(to) / Math.PI };
  }
  const next = () => { if (touched) return; stop = (stop + 1) % STOPS.length; fly(STOPS[stop], HOME, 3200); };
  controls.addEventListener('start', () => { touched = true; flight = null; clearTimeout(timer); });
  controls.addEventListener('change', () => { dirty = 2; });

  // Click or tap a dot to fly down to it
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 500) return;
    const box = renderer.domElement.getBoundingClientRect(), hit = pins
      .filter(b => b.dot.visible)
      .map(b => { const v = b.at.clone().project(camera); return { b, px: Math.hypot((v.x + 1) / 2 * box.width + box.left - e.clientX, (1 - v.y) / 2 * box.height + box.top - e.clientY) }; })
      .sort((a, b) => a.px - b.px)[0];
    if (hit && hit.px < 28) { fly([hit.b.p.lat, hit.b.p.lon], R * 1.75, 2200); el.dataset.picked = hit.b.p.name; }
  });

  new ResizeObserver(() => { const w = el.clientWidth; renderer.setSize(w, w, false); dirty = 2; }).observe(el);

  const eye = new Vector3();
  function frame(now) {
    if (flight) {
      const k = Math.min(1, (now - flight.t0) / flight.ms), e = ease(k);
      camera.position.copy(flight.from).lerp(flight.to, e).normalize()
        .multiplyScalar(flight.d0 + (flight.d1 - flight.d0) * e + flight.arc * Math.sin(Math.PI * e));
      camera.lookAt(0, 0, 0);
      if (k === 1) { flight = null; if (!touched) timer = setTimeout(next, 4000); }
      dirty = 2;
    } else if (controls.update()) dirty = 2; // true while a spin is still slowing down
    const d = camera.position.length();
    eye.copy(camera.position).normalize();
    if (!dirty) return;
    dirty = Math.max(0, dirty - 1);
    const size = .011 + .011 * fade(d, HOME * .85, R * 1.75); // small at rest, about twice as big zoomed in
    for (const b of pins) { b.dot.visible = b.dir.dot(eye) > R / d; b.dot.scale.setScalar(size); } // hidden behind the horizon
    controls.rotateSpeed = Math.max(.1, (d - R) / (HOME - R)) * .7; // spin slower when zoomed in
    earth.material.uniforms.sun.value.lerpVectors(SUN_FAR, SUN_NEAR, fade(d, HOME * .85, R * 1.9)).normalize();
    for (const g of glows) g.material.opacity = .55 + .45 * fade(d, HOME, R * 1.8); // brighter as you zoom in
    [el.dataset.lat, el.dataset.lon] = facing(camera.position).map(v => v.toFixed(2));
    el.dataset.dist = d.toFixed(1);
    renderer.render(scene, camera);
  }

  // Draw only while the globe is on screen; the first time it shows, ease in, then start the tour
  new IntersectionObserver(([e]) => {
    renderer.setAnimationLoop(e.isIntersecting ? frame : null);
    if (!e.isIntersecting || started) return;
    started = true;
    if (!calm) fly(STOPS[0], HOME, 2400); // when it lands, the tour waits 4 s, then heads to India
  }).observe(el);
}
