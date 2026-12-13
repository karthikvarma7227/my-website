// The dotted globe on the About page: land as dots, a pin per visited park, and my places joined by arcs.
// Drag (or swipe sideways) to spin it; it turns slowly on its own while on screen.
// The math (project, facing) is checked by _tests/globe.test.mjs; loads as window.Globe in a browser.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Globe = make();
})(this, function () {
  const D = Math.PI / 180;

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

  // Points along the great circle from a to b, lifted off the surface in the middle
  function arc(a, b, steps = 40) {
    const v = ([lat, lon]) => { const p = lat * D, l = lon * D; return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)]; };
    const A = v(a), B = v(b), w = Math.acos(A[0] * B[0] + A[1] * B[1] + A[2] * B[2]), out = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w);
      const [x, y, z] = [0, 1, 2].map(k => A[k] * s1 + B[k] * s2);
      out.push([Math.asin(y) / D, Math.atan2(x, z) / D, 1 + .05 * Math.sin(Math.PI * t) * w]);
    }
    return out;
  }

  function mount(canvas, { dots, pins, places, start, calm }) {
    const ctx = canvas.getContext('2d');
    const AUTO = calm ? 0 : .0022;
    let [yaw, tilt] = facing(start[0], start[1]), vel = AUTO, drag = null, visible = true, raf = 0, size = 0, dpr = 1;
    const arcs = places.slice(1).map((p, i) => arc([places[i].lat, places[i].lon], [p.lat, p.lon]));
    canvas.dataset.pins = pins.length + places.length;

    function draw() {
      const r = size / 2 * .9, c = size / 2;
      const at = (lat, lon, lift = 1) => { const [x, y, z] = project(lat, lon, yaw, tilt); return [c + x * r * lift, c + y * r * lift, z]; };
      ctx.clearRect(0, 0, size, size);
      const g = ctx.createRadialGradient(c - r * .35, c - r * .4, r * .05, c, c, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e4e4ea');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c, c, r, 0, 2 * Math.PI); ctx.fill();

      const s = 1.7 * dpr;
      ctx.fillStyle = '#1d1d1f';
      for (let i = 0; i < dots.length; i += 2) {
        const [x, y, z] = at(dots[i] / 10, dots[i + 1] / 10);
        if (z <= 0) continue;
        ctx.globalAlpha = .12 + .5 * z;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
      ctx.fillStyle = '#0071e3';
      for (const [lat, lon] of pins) {
        const [x, y, z] = at(lat, lon);
        if (z <= 0) continue;
        ctx.globalAlpha = .4 + .6 * z;
        ctx.beginPath(); ctx.arc(x, y, 2.6 * dpr, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#a259ff'; ctx.lineWidth = 1.6 * dpr; ctx.lineCap = 'round';
      for (const line of arcs) {
        ctx.beginPath();
        let on = false;
        for (const [lat, lon, lift] of line) {
          const [x, y, z] = at(lat, lon, lift);
          if (z > -.05) on ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          on = z > -.05;
        }
        ctx.stroke();
      }
      ctx.font = `600 ${12 * dpr}px -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif`;
      ctx.textBaseline = 'middle';
      for (const p of places) {
        const [x, y, z] = at(p.lat, p.lon);
        if (z <= 0) continue;
        ctx.globalAlpha = Math.min(1, z * 2.5);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#a259ff'; ctx.lineWidth = 2.4 * dpr;
        ctx.beginPath(); ctx.arc(x, y, 4.5 * dpr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1d1d1f';
        ctx.fillText(p.name, x + 9 * dpr, y);
      }
      ctx.globalAlpha = 1;
      canvas.dataset.yaw = yaw.toFixed(3);
    }

    function frame() {
      raf = 0;
      if (!drag) {
        yaw += vel;
        vel += (AUTO - vel) * .04;
        if (Math.abs(vel - AUTO) < 1e-5) vel = AUTO;
      }
      draw();
      if (visible && (vel || drag)) raf = requestAnimationFrame(frame);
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
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      kick();
    });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      const k = 2 / Math.max(1, canvas.clientWidth), dx = (e.clientX - drag.x) * k, dy = (e.clientY - drag.y) * k;
      yaw += dx;
      tilt = Math.max(-1, Math.min(1, tilt + dy));
      vel = dx * .6;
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

  return { project, facing, mount };
});
