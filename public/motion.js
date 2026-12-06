/*
  Editorial-style motion for the home page (lenis + GSAP ScrollTrigger/Flip + SplitType).
  Never changes colors, fonts, sizes or HTML structure: it only reads data-* attributes and
  only animates transform, opacity and clip-path.

    [data-reveal] [data-delay="0.2"]   split into lines, each line slides up inside a mask
    [data-clip="left|right|up"]        reveal the frame with clip-path
    [data-parallax="-30"]              shift on the Y axis with scroll progress (px)
    [data-magnetic]                    pull gently toward the pointer
    [data-tilt="8"]                    3D tilt toward the pointer (degrees), with a glare
*/
(() => {
  'use strict';
  const root = document.documentElement;
  const ready = () => { window.__motionReady = true; root.classList.remove('motion'); };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !window.gsap || !window.ScrollTrigger || !window.Lenis || !window.SplitType) return ready();

  const { gsap, ScrollTrigger, Flip, Lenis, SplitType } = window;
  gsap.registerPlugin(ScrollTrigger, Flip);

  // ---------- Smooth scroll, synced with ScrollTrigger ----------
  const lenis = new Lenis({ autoRaf: false, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (time) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const ctx = gsap.context(() => {});
  const observers = [];

  // ---------- [data-reveal] ----------
  // Wrap each line in an overflow:hidden mask. Pad 0.1em above/below (offset by a negative margin)
  // so diacritics are not clipped and the layout stays the same.
  // SplitType treats nested tags (span.muted, span.mono) as one block, which changes line breaks.
  // For such elements, keep the original lines and slide the whole block inside one mask.
  function splitBlock(el) {
    const mask = document.createElement('div');
    mask.className = 'line-mask';
    const inner = document.createElement('div');
    while (el.firstChild) inner.appendChild(el.firstChild);
    mask.appendChild(inner);
    el.appendChild(mask);
    return {
      lines: [inner],
      revert() { while (inner.firstChild) el.insertBefore(inner.firstChild, mask); mask.remove(); },
    };
  }

  function splitLines(el) {
    if (el.querySelector(':scope *:not(br)')) return splitBlock(el);
    const split = new SplitType(el, { types: 'lines' });
    (split.lines || []).forEach((line) => {
      const mask = document.createElement('div');
      mask.className = 'line-mask';
      line.parentNode.insertBefore(mask, line);
      mask.appendChild(line);
    });
    return split;
  }

  function reveal(el) {
    const state = { split: null, tween: null, played: false, width: el.offsetWidth };
    const delay = parseFloat(el.dataset.delay) || 0;

    const build = () => ctx.add(() => {
      state.split = splitLines(el);
      gsap.set(el, { visibility: 'visible' });
      if (state.played) return;
      state.tween = gsap.from(state.split.lines, {
        yPercent: 110,
        duration: 1.1,
        ease: 'power4.out',
        stagger: 0.08,
        delay,
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        onComplete: () => { state.played = true; },
      });
    });
    build();

    // Re-split lines when the width changes.
    let timer;
    const ro = new ResizeObserver(() => {
      const w = el.offsetWidth;
      if (w === state.width) return;
      state.width = w;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (state.tween) {
          state.played = state.played || state.tween.progress() > 0;
          if (state.tween.scrollTrigger) state.tween.scrollTrigger.kill();
          state.tween.progress(1).kill();
        }
        state.split.revert();
        build();
        ScrollTrigger.refresh();
      }, 150);
    });
    ro.observe(el);
    observers.push(ro);
  }

  // ---------- [data-clip] ----------
  const CLIP_FROM = {
    left: 'inset(0% 100% 0% 0%)',
    right: 'inset(0% 0% 0% 100%)',
    up: 'inset(100% 0% 0% 0%)',
  };
  function clip(el) {
    const from = CLIP_FROM[el.dataset.clip] || CLIP_FROM.up;
    gsap.set(el, { visibility: 'visible' });
    gsap.fromTo(el, { clipPath: from }, {
      clipPath: 'inset(0% 0% 0% 0%)',
      duration: 1.2,
      ease: 'power3.inOut',
      clearProps: 'clipPath',
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  }

  // ---------- [data-parallax] ----------
  function parallax(el) {
    const amount = parseFloat(el.dataset.parallax) || 0;
    if (!amount) return;
    gsap.to(el, {
      y: amount,
      ease: 'none',
      scrollTrigger: { trigger: el, start: 'clamp(top bottom)', end: 'bottom top', scrub: 1 },
    });
  }

  // ---------- [data-magnetic] ----------
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  function magnetic(el) {
    if (!finePointer) return;
    const strength = parseFloat(el.dataset.magnetic) || 0.35;
    let xTo = null;
    let yTo = null;
    const onEnter = () => {
      xTo = gsap.quickTo(el, 'x', { duration: 0.4, ease: 'power3.out' });
      yTo = gsap.quickTo(el, 'y', { duration: 0.4, ease: 'power3.out' });
    };
    const onMove = (e) => {
      if (!xTo) onEnter();
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    };
    const onLeave = () => {
      xTo = yTo = null;
      gsap.to(el, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1, 0.4)', overwrite: true });
    };
    el.addEventListener('pointerenter', onEnter);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    ctx.add(() => () => {
      el.removeEventListener('pointerenter', onEnter);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    });
  }

  // ---------- [data-tilt] ----------
  // 3D tilt toward the pointer, with a glare that follows the mouse.
  function tilt(el) {
    if (!finePointer) return;
    const max = parseFloat(el.dataset.tilt) || 8;
    gsap.set(el, { transformPerspective: 900 });
    const rx = gsap.quickTo(el, 'rotationX', { duration: 0.5, ease: 'power3.out' });
    const ry = gsap.quickTo(el, 'rotationY', { duration: 0.5, ease: 'power3.out' });
    const onMove = (e) => {
      const r = el.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      ry((nx - 0.5) * 2 * max);
      rx((0.5 - ny) * 2 * max);
      el.style.setProperty('--gx', `${(nx * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${(ny * 100).toFixed(1)}%`);
      el.style.setProperty('--go', '1');
    };
    const onLeave = () => {
      el.style.setProperty('--go', '0');
      gsap.to(el, { rotationX: 0, rotationY: 0, duration: 1, ease: 'elastic.out(1, 0.5)', overwrite: true });
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    ctx.add(() => () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    });
  }

  // Wait for fonts before splitting so line counts match the real text.
  const start = () => {
    ctx.add(() => {
      document.querySelectorAll('[data-reveal]').forEach(reveal);
      document.querySelectorAll('[data-clip]').forEach(clip);
      document.querySelectorAll('[data-parallax]').forEach(parallax);
      document.querySelectorAll('[data-magnetic]').forEach(magnetic);
      document.querySelectorAll('[data-tilt]').forEach(tilt);
    });
    ready();
    ScrollTrigger.refresh();
  };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start, start);

  // Clean up when leaving the page (bfcache, navigation).
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    observers.forEach((o) => o.disconnect());
    ctx.revert();
    gsap.ticker.remove(tick);
    lenis.destroy();
  });
})();
