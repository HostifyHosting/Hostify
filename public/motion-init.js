// Runs in <head> before first paint: briefly hides animated elements to avoid a flash.
// If the libraries fail to load, everything is shown again after 4 seconds.
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  root.classList.add('motion');
  setTimeout(() => { if (!window.__motionReady) root.classList.remove('motion'); }, 4000);
})();
