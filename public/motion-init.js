// Chạy trong <head>, trước khi vẽ: ẩn tạm các phần tử sẽ có hiệu ứng để không bị nháy.
// Nếu thư viện không tải được thì sau 4 giây hiện lại bình thường.
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  root.classList.add('motion');
  setTimeout(() => { if (!window.__motionReady) root.classList.remove('motion'); }, 4000);
})();
