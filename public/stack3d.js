/*
  A stack of 3 "deploy layers" in the hero, built with CSS 3D (no WebGL, no libraries).
  - Each face is lit from its rotated normal (light from top, left, front),
    so the block really changes shade as it turns.
  - On load: the layers drop in and stack one by one, like a deployment.
  - Pointer: tilts toward the cursor. Scroll: layers separate and rotate further.
  - prefers-reduced-motion: draws a single static frame.
*/
(() => {
  'use strict';
  const stage = document.querySelector('[data-stack3d]');
  if (!stage) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const LAYERS = 3;
  const LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5v14H3zM16 3h5v14h-5zM8 10h8v4H8z"/></svg>';
  // Local normal of each face (y axis points down, as in CSS).
  const FACES = {
    top: [0, -1, 0], bottom: [0, 1, 0], front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0],
  };
  const LIGHT = norm([-0.45, -1, 0.75]);

  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rad = (d) => (d * Math.PI) / 180;
  const easeOutBack = (t) => { const c = 1.4; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

  // ---------- Build the DOM ----------
  let dims = null;
  const slabs = [];
  const faces = [];
  const scene = document.createElement('div');
  scene.className = 's3-scene';
  const floor = document.createElement('div');
  floor.className = 's3-floor';
  scene.appendChild(floor);
  for (let i = 0; i < LAYERS; i++) {
    const slab = document.createElement('div');
    slab.className = 's3-slab';
    for (const name of Object.keys(FACES)) {
      const f = document.createElement('div');
      f.className = `s3-face s3-${name}`;
      if (name === 'top' && i === LAYERS - 1) f.innerHTML = LOGO;
      slab.appendChild(f);
      faces.push({ el: f, n: FACES[name], d: -1 });
    }
    scene.appendChild(slab);
    slabs.push({ el: slab, start: 0.25 + i * 0.22 });
  }
  stage.appendChild(scene);

  function layout() {
    const w = stage.clientWidth || 360;
    const S = Math.round(clamp(w * 0.46, 120, 210));
    const T = Math.round(S * 0.13);
    dims = { S, T, G: Math.round(S * 0.1) };
    stage.style.setProperty('--S', `${S}px`);
    stage.style.setProperty('--T', `${T}px`);
  }
  layout();

  // ---------- Shading ----------
  // Apply rotateX(ax) rotateY(ay) in CSS order (right to left: Y first, then X).
  function shade(ax, ay) {
    const cx = Math.cos(rad(ax)), sx = Math.sin(rad(ax));
    const cy = Math.cos(rad(ay)), sy = Math.sin(rad(ay));
    for (const f of faces) {
      const [x, y, z] = f.n;
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      const y2 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      const d = Math.max(0, x1 * LIGHT[0] + y2 * LIGHT[1] + z2 * LIGHT[2]);
      // Stronger rim light on faces turned toward the viewer.
      const rim = Math.max(0, z2);
      if (Math.abs(d - f.d) > 0.004) {
        f.d = d;
        f.el.style.setProperty('--d', d.toFixed(3));
        f.el.style.setProperty('--r', rim.toFixed(3));
      }
    }
  }

  // ---------- State ----------
  const BASE = { ax: -26, ay: 42 };
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollP = 0;
  let t0 = 0;

  function frame(now) {
    if (!t0) t0 = now;
    const t = (now - t0) / 1000;

    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    const ax = BASE.ax + pointer.y * -10 - scrollP * 14;
    const ay = BASE.ay + Math.sin(t * 0.45) * 7 + pointer.x * 18 + scrollP * 50;
    const float = Math.sin(t * 0.9) * 6;
    scene.style.transform = `translateY(${float.toFixed(2)}px) rotateX(${ax.toFixed(2)}deg) rotateY(${ay.toFixed(2)}deg)`;

    const { T, G } = dims;
    const gap = T + G + scrollP * dims.S * 0.32;
    const mid = (LAYERS - 1) / 2;
    slabs.forEach((s, i) => {
      const p = clamp((t - s.start) / 0.9, 0, 1);
      const drop = (1 - easeOutBack(p)) * -dims.S * 1.6;
      s.el.style.transform = `translateY(${((mid - i) * gap + drop).toFixed(2)}px)`;
      s.el.style.setProperty('--o', clamp(p * 2.2, 0, 1).toFixed(3));
    });
    shade(ax, ay);
  }

  if (reduce) {
    t0 = -1e6;
    frame(0);
    window.addEventListener('resize', () => { layout(); frame(0); });
    return;
  }

  // Only animate while the hero is on screen and the tab is visible.
  let raf = 0;
  let visible = true;
  const loop = (now) => { frame(now); raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0; };
  const resume = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; resume(); }).observe(stage);
  document.addEventListener('visibilitychange', resume);

  const hero = stage.closest('section') || document.body;
  const onScroll = () => {
    const r = hero.getBoundingClientRect();
    scrollP = clamp(-r.top / Math.max(1, r.height), 0, 1);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (finePointer) {
    window.addEventListener('pointermove', (e) => {
      pointer.tx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
      pointer.ty = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { pointer.tx = 0; pointer.ty = 0; });
  }

  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 120); });
  resume();
})();
