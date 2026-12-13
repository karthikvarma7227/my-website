// Interactive star field for the home page hero: stars swirl toward the pointer, clicks set off sparks.
(function () {
  const hero = document.querySelector('.hero');
  const canvas = hero.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LINK = 120, REACH = 200, MAX_SPEED = 3;
  const mouse = { x: -1e4, y: -1e4 };
  let W, H, stars = [], sparks = [];

  function resize() {
    if (hero.clientWidth === W && hero.clientHeight === H) return; // phone address bars fire resize while scrolling
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = hero.clientWidth; H = hero.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(150, Math.floor(W * H / 8000));
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - .5) * .5, vy: (Math.random() - .5) * .5,
      r: Math.random() * 1.6 + .7, hue: 180 + Math.random() * 140
    }));
  }

  function burst(x, y) {
    for (const s of stars) { // shockwave pushes nearby stars away
      const dx = s.x - x, dy = s.y - y, d = Math.hypot(dx, dy) || 1;
      if (d < 260) { const f = (1 - d / 260) * 9; s.vx += dx / d * f; s.vy += dy / d * f; }
    }
    const hue = Math.random() * 360;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, v = Math.random() * 6 + 1;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, hue: hue + Math.random() * 60 });
    }
  }

  function step() {
    for (const s of stars) {
      const dx = mouse.x - s.x, dy = mouse.y - s.y, d = Math.hypot(dx, dy);
      if (d < REACH && d > 1) { // pull in and swirl around the pointer
        const f = 1 - d / REACH;
        s.vx += (dx / d * .04 - dy / d * .09) * f;
        s.vy += (dy / d * .04 + dx / d * .09) * f;
      }
      s.vx += (Math.random() - .5) * .03; s.vy += (Math.random() - .5) * .03;
      if (Math.hypot(s.vx, s.vy) > MAX_SPEED) { s.vx *= .94; s.vy *= .94; }
      s.vx *= .995; s.vy *= .995;
      s.x += s.vx; s.y += s.vy;
      if (s.x < 0) { s.x = 0; s.vx = Math.abs(s.vx); }
      if (s.x > W) { s.x = W; s.vx = -Math.abs(s.vx); }
      if (s.y < 0) { s.y = 0; s.vy = Math.abs(s.vy); }
      if (s.y > H) { s.y = H; s.vy = -Math.abs(s.vy); }
    }
    for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.vx *= .96; p.vy = p.vy * .96 + .06; p.life -= .016; }
    sparks = sparks.filter(p => p.life > 0);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    for (let i = 0; i < stars.length; i++) {
      const a = stars[i];
      for (let j = i + 1; j < stars.length; j++) {
        const b = stars[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < LINK) {
          ctx.strokeStyle = `hsla(${a.hue},90%,70%,${(1 - d / LINK) * .35})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      const dm = Math.hypot(a.x - mouse.x, a.y - mouse.y);
      if (dm < REACH) {
        ctx.strokeStyle = `hsla(${a.hue},100%,75%,${(1 - dm / REACH) * .6})`;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      }
    }
    for (const s of stars) {
      ctx.fillStyle = `hsl(${s.hue},100%,80%)`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of sparks) {
      ctx.fillStyle = `hsla(${p.hue},100%,65%,${p.life})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2 * p.life + .5, 0, Math.PI * 2); ctx.fill();
    }
  }

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);
  function loop() { if (visible) { step(); draw(); } requestAnimationFrame(loop); }

  const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  addEventListener('resize', () => { resize(); if (reduceMotion) draw(); });
  hero.addEventListener('pointermove', e => { [mouse.x, mouse.y] = local(e); });
  hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -1e4; });
  hero.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') mouse.x = mouse.y = -1e4; });
  hero.addEventListener('pointerdown', e => {
    if (e.target.closest('a')) return; // let buttons work normally
    const [x, y] = local(e); [mouse.x, mouse.y] = [x, y]; burst(x, y);
  });

  resize();
  if (reduceMotion) draw(); else loop(); // reduced motion: one still frame
})();
