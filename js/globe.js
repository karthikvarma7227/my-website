// The dotted globe on the About page: land as dots (India and the USA bolder), a pin per visited park, and my places.
// It glides between its stops (the USA, then India) and rests on each; drag (or swipe sideways) to spin it yourself.
// The math (project, facing, eastTo) is checked by _tests/globe.test.mjs; loads as window.Globe in a browser.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Globe = make();
})(this, function () {
  const D = Math.PI / 180, TAU = 2 * Math.PI;

  // A point on the unit sphere after turning the globe by yaw (around the poles) and tilt (toward you), both radians.
  // x is right, y is down, z > 0 faces you.
  function project(lat, lon, yaw, tilt) {
    const p = lat * D, l = lon * D + yaw, c = Math.cos(p);
    const X = c * Math.sin(l), Y = Math.sin(p), Z = c * Math.cos(l);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    return [X, -(Y * ct - Z * st), Y * st + Z * ct];
  }
  // The yaw and tilt that put lat/lon in the middle
  const facing = (lat, lon) => [-lon * D, lat * D];
  // The yaw that faces lon, reached by turning east (yaw going down) less than a full turn from yaw
  const eastTo = (yaw, lon) => { let t = -lon * D; while (t > yaw) t -= TAU; while (t <= yaw - TAU) t += TAU; return t; };

  function mount(canvas, { dots, focus = [], pins, places, stops, calm }) {
    const ctx = canvas.getContext('2d');
    const bold = new Uint8Array(dots.length / 2);
    for (const i of focus) bold[i] = 1;
    let [yaw, tilt] = facing(...stops[0]), stop = 0, rest = 0;
    let target = [yaw, tilt], vel = 0, drag = null, visible = true, raf = 0, size = 0, dpr = 1;
    canvas.dataset.pins = pins.length + places.length;

    function draw() {
      const r = size / 2 * .9, c = size / 2;
      const at = (lat, lon) => { const [x, y, z] = project(lat, lon, yaw, tilt); return [c + x * r, c + y * r, z]; };
      ctx.clearRect(0, 0, size, size);
      const g = ctx.createRadialGradient(c - r * .35, c - r * .4, r * .05, c, c, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e4e4ea');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c, c, r, 0, TAU); ctx.fill();

      ctx.fillStyle = '#1d1d1f';
      for (let i = 0; i < dots.length; i += 2) {
        const [x, y, z] = at(dots[i] / 10, dots[i + 1] / 10);
        if (z <= 0) continue;
        const b = bold[i / 2], s = (b ? 1.9 : 1.6) * dpr;
        ctx.globalAlpha = b ? .35 + .65 * z : .1 + .4 * z;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
      ctx.fillStyle = '#0071e3';
      for (const [lat, lon] of pins) {
        const [x, y, z] = at(lat, lon);
        if (z <= 0) continue;
        ctx.globalAlpha = .4 + .6 * z;
        ctx.beginPath(); ctx.arc(x, y, 2.6 * dpr, 0, TAU); ctx.fill();
      }
      // My places: a ring each; the ones with a note also get their name
      ctx.font = `600 ${12 * dpr}px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif`;
      ctx.textBaseline = 'middle';
      for (const p of places) {
        const [x, y, z] = at(p.lat, p.lon);
        if (z <= 0) continue;
        ctx.globalAlpha = Math.min(1, z * 2.5);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#a259ff'; ctx.lineWidth = 2.2 * dpr;
        ctx.beginPath(); ctx.arc(x, y, (p.note ? 4.5 : 3.2) * dpr, 0, TAU); ctx.fill(); ctx.stroke();
        if (!p.note) continue;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5 * dpr; ctx.lineJoin = 'round'; // a halo, so the name reads over park pins
        ctx.strokeText(p.name, x + 9 * dpr, y);
        ctx.fillStyle = '#1d1d1f';
        ctx.fillText(p.name, x + 9 * dpr, y);
      }
      ctx.globalAlpha = 1;
      canvas.dataset.yaw = yaw.toFixed(3);
    }

    // Glide to the current stop, rest there, then move on (always turning east, so it keeps going round)
    function tour(now) {
      const dy = target[0] - yaw, dt = target[1] - tilt;
      if (Math.abs(dy) < .002 && Math.abs(dt) < .002) {
        if (!rest) rest = now;
        if (now - rest < 3500) return false;
        stop = (stop + 1) % stops.length;
        target = [eastTo(yaw, stops[stop][1]), stops[stop][0] * D];
        rest = 0;
      }
      yaw += Math.max(-.025, Math.min(.025, dy * .05));
      tilt += dt * .05;
      return true;
    }

    function frame(now) {
      raf = 0;
      let moved = !!drag;
      if (!drag && Math.abs(vel) > .0004) { yaw += vel; vel *= .94; moved = true; } // coast after a flick
      else if (!drag) {
        if (vel) { vel = 0; target = [eastTo(yaw, stops[stop][1]), stops[stop][0] * D]; rest = 0; } // pick the tour back up from here
        if (!calm) moved = tour(now) || moved;
      }
      if (moved) draw();
      if (visible && (!calm || drag || vel)) raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      size = Math.round(canvas.clientWidth * dpr);
      canvas.width = canvas.height = size;
      draw();
    }

    // Sideways drags spin; on phones up-and-down still scrolls the page (touch-action: pan-y in the CSS)
    canvas.addEventListener('pointerdown', e => {
      drag = { x: e.clientX, y: e.clientY };
      vel = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      kick();
    });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      const k = 2 / Math.max(1, canvas.clientWidth), dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
      yaw += dx;
      tilt = Math.max(-1, Math.min(1, tilt + dy));
      vel = dx * .6 || 1e-9; // never exactly 0, so the tour restarts from here after letting go
      drag = { x: e.clientX, y: e.clientY };
      draw();
    });
    const end = () => { drag = null; kick(); };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else addEventListener('resize', resize);
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe(canvas);
    resize();
    kick();
  }

  return { project, facing, eastTo, mount };
});
