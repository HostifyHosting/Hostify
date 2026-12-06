// Trang chủ: đổi nút theo trạng thái đăng nhập và hiện đúng domain project.
fetch('/api/auth/me', { credentials: 'same-origin' })
  .then((r) => r.json())
  .then((r) => {
    if (r.user) {
      document.querySelectorAll('[data-auth="guest"]').forEach((el) => { el.hidden = true; });
      document.querySelectorAll('[data-auth="user"]').forEach((el) => { el.hidden = false; });
    }
    if (r.domain) document.querySelectorAll('#dom, .dom').forEach((el) => { el.textContent = r.domain; });
  })
  .catch(() => {});
