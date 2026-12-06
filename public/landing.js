// Home page: swap buttons based on sign-in state and show the real project domain.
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
