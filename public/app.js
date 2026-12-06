/* Hostify dashboard — không framework, không build. Mọi nội dung người dùng được gắn bằng textContent. */
(function () {
  'use strict';

  // ---------- Tiện ích DOM ----------
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach((x) => append(el, x));
    else el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }

  const ICONS = {
    plus: 'M12 5v14M5 12h14',
    github: 'M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22',
    external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3',
    upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
    rocket: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09zM12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
    copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    trash: 'M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    folder: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
    zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
    database: 'M12 8c4.97 0 9-1.34 9-3s-4.03-3-9-3-9 1.34-9 3 4.03 3 9 3zM21 12c0 1.66-4 3-9 3s-9-1.34-9-3M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5',
    key: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
    log: 'M4 6h16M4 12h16M4 18h10',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
    refresh: 'M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15',
    branch: 'M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9',
    globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
    play: 'M5 3l14 9-14 9V3z',
    lock: 'M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM7 11V7a5 5 0 0 1 10 0v4',
    back: 'M19 12H5M12 19l-7-7 7-7',
  };
  function icon(name, cls) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', ICONS[name] || '');
    s.appendChild(p);
    return s;
  }
  function logo() {
    const wrap = document.createElement('span');
    wrap.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#000"/><path fill="#fff" d="M7.9 11.5h4.5v12.6H7.9zM19.6 7.9h4.5v12.6h-4.5zM12.4 14.2h7.2v3.6h-7.2z"/></svg>';
    return wrap.firstChild;
  }

  // ---------- API ----------
  async function api(method, url, body, opts) {
    opts = opts || {};
    const init = { method, headers: {}, credentials: 'same-origin' };
    if (body instanceof Blob || body instanceof ArrayBuffer) { init.body = body; init.headers['content-type'] = 'application/octet-stream'; }
    else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
    let res;
    try { res = await fetch(url, init); } catch (e) { throw Object.assign(new Error('Không kết nối được tới máy chủ.'), { network: true }); }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401 && !opts.allow401) { go('/login?next=' + encodeURIComponent(location.pathname)); throw new Error('Bạn cần đăng nhập.'); }
    if (!res.ok) throw Object.assign(new Error((data && data.error) || 'Lỗi ' + res.status), { status: res.status, field: data && data.field });
    return data;
  }

  // ---------- Toast / dialog ----------
  function toast(msg, kind) {
    const t = h('div', { class: 'toast' + (kind === 'error' ? ' error' : '') }, msg);
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.remove(), kind === 'error' ? 6000 : 3500);
  }
  function confirmDialog(opts) {
    return new Promise((resolve) => {
      const input = opts.typeToConfirm ? h('input', { type: 'text', autocomplete: 'off', 'aria-label': 'Gõ để xác nhận' }) : null;
      const ok = h('button', { class: 'btn ' + (opts.danger ? 'danger solid' : 'primary'), type: 'submit', disabled: Boolean(input) }, opts.ok || 'Đồng ý');
      const dlg = h('dialog', { 'aria-labelledby': 'dlg-t' },
        h('form', { method: 'dialog' },
          h('div', { class: 'card-body' },
            h('h2', { id: 'dlg-t', text: opts.title }),
            opts.text ? h('p', { class: 'muted', text: opts.text }) : null,
            input ? h('div', { class: 'field' }, h('label', null, 'Gõ ', h('code', { text: opts.typeToConfirm }), ' để xác nhận'), input) : null,
          ),
          h('div', { class: 'card-foot' }, h('span'), h('div', { class: 'row' },
            h('button', { class: 'btn', type: 'button', onclick: () => { dlg.close(); } }, 'Huỷ'), ok)),
        ));
      if (input) input.addEventListener('input', () => { ok.disabled = input.value !== opts.typeToConfirm; });
      dlg.addEventListener('close', () => { const v = dlg.returnValue !== '' && (!input || input.value === opts.typeToConfirm); dlg.remove(); resolve(v ? (input ? input.value : true) : false); });
      ok.addEventListener('click', () => { dlg.returnValue = 'ok'; });
      document.body.appendChild(dlg);
      dlg.showModal();
      (input || ok).focus();
    });
  }

  function busy(btn, on) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.setAttribute('aria-busy', 'true'); btn.prepend(h('span', { class: 'spin', 'aria-hidden': 'true' })); }
    else { btn.removeAttribute('aria-busy'); if (btn.dataset.label !== undefined) btn.innerHTML = btn.dataset.label; }
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Đã sao chép.'); } catch (e) { toast('Không sao chép được, hãy chọn và copy thủ công.', 'error'); }
  }

  // ---------- Định dạng ----------
  function ago(ts) {
    if (!ts) return '—';
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 45) return 'vừa xong';
    if (s < 3600) return Math.round(s / 60) + ' phút trước';
    if (s < 86400) return Math.round(s / 3600) + ' giờ trước';
    if (s < 86400 * 30) return Math.round(s / 86400) + ' ngày trước';
    return new Date(ts).toLocaleDateString('vi-VN');
  }
  const fullTime = (ts) => (ts ? new Date(ts).toLocaleString('vi-VN') : '');
  function bytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }
  const STATE = { ready: 'Sẵn sàng', error: 'Lỗi', building: 'Đang build', queued: 'Đang chờ' };
  const stateBadge = (s) => h('span', { class: 'badge ' + s, text: STATE[s] || s });
  const host = (url) => url.replace(/^https?:\/\//, '');

  // ---------- Trạng thái ----------
  let me = null;
  let meta = { github: false, signup: true };
  const lim = (k, d) => (meta.limits && meta.limits[k] !== undefined ? meta.limits[k] : d);
  let pollTimer = null;

  // ---------- Router ----------
  const routes = [];
  function route(pattern, fn, opts) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
    routes.push({ re, keys, fn, opts: opts || {} });
  }
  function go(path, replace) {
    if (replace) history.replaceState(null, '', path); else history.pushState(null, '', path);
    render();
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/^\/(dashboard|login|signup)/.test(url.pathname)) return;
    e.preventDefault();
    go(url.pathname + url.search);
  });
  window.addEventListener('popstate', render);

  async function render() {
    clearInterval(pollTimer);
    pollTimer = null;
    const path = location.pathname;
    for (const r of routes) {
      const m = r.re.exec(path);
      if (!m) continue;
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      if (r.opts.auth && !me) return go('/login?next=' + encodeURIComponent(path + location.search), true);
      if (r.opts.guest && me) return go('/dashboard', true);
      const root = document.getElementById('app');
      try {
        const view = await r.fn(params, new URLSearchParams(location.search));
        root.replaceChildren(view);
      } catch (e) {
        root.replaceChildren(shell(h('div', { class: 'page' }, h('div', { class: 'alert error', role: 'alert' }, e.message))));
      }
      window.scrollTo(0, 0);
      const h1 = root.querySelector('h1');
      document.title = (h1 ? h1.textContent + ' · ' : '') + 'Hostify';
      return;
    }
    document.getElementById('app').replaceChildren(shell(h('div', { class: 'page' }, h('h1', null, 'Không tìm thấy trang'), h('p', { class: 'muted' }, h('a', { href: '/dashboard' }, 'Về danh sách project')))));
  }

  // ---------- Khung ----------
  function initials(u) {
    const s = (u.name || u.email || u.github || '?').trim();
    return s.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  }
  function shell(content, active) {
    const pop = h('div', { class: 'menu-pop', role: 'menu', hidden: true });
    const btn = h('button', { class: 'menu-btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Tài khoản' }, h('span', { class: 'avatar', text: me ? initials(me) : '?' }));
    if (me) {
      append(pop, [
        h('div', { class: 'who' }, h('div', { style: 'font-weight:600', text: me.name || me.github || 'Tài khoản' }), h('div', { class: 'muted truncate', text: me.email || ('@' + me.github) })),
        h('a', { href: '/dashboard', role: 'menuitem' }, icon('folder'), 'Project'),
        h('a', { href: '/dashboard/account', role: 'menuitem' }, icon('user'), 'Tài khoản'),
        me.admin ? h('a', { href: '/dashboard/admin', role: 'menuitem' }, icon('shield'), 'Quản trị') : null,
        h('hr'),
        h('button', { role: 'menuitem', type: 'button', onclick: logout }, icon('logout'), 'Đăng xuất'),
      ]);
    }
    const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); });
    document.addEventListener('click', close, { once: true });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    const navLink = (href, label, key) => h('a', { href, 'aria-current': active === key ? 'page' : null }, label);
    return h('div', null,
      h('header', { class: 'topbar' }, h('div', { class: 'topbar-inner' },
        h('a', { class: 'brand', href: '/', 'aria-label': 'Hostify, trang chủ' }, logo(), h('span', { class: 'hide-sm' }, 'Hostify')),
        h('nav', { class: 'nav', 'aria-label': 'Chính' },
          navLink('/dashboard', 'Project', 'projects'),
          navLink('/dashboard/account', 'Tài khoản', 'account'),
          me && me.admin ? navLink('/dashboard/admin', 'Quản trị', 'admin') : null),
        h('div', { class: 'spacer' }),
        h('a', { class: 'btn sm ghost hide-sm', href: '/docs' }, 'Tài liệu'),
        h('div', { class: 'menu' }, btn, pop),
      )),
      h('main', { id: 'main' }, content));
  }

  async function logout() {
    await api('POST', '/api/auth/logout', {}).catch(() => {});
    me = null;
    toast('Đã đăng xuất.');
    go('/login');
  }

  function fieldError(form, err) {
    form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
    form.querySelectorAll('.error-text').forEach((x) => x.remove());
    const input = err.field && form.querySelector('[name="' + err.field + '"]');
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      const id = 'err-' + err.field;
      input.setAttribute('aria-describedby', id);
      input.closest('.field').appendChild(h('p', { class: 'error-text', id, role: 'alert', text: err.message }));
      input.focus();
    } else {
      const box = form.querySelector('.form-alert');
      if (box) { box.hidden = false; box.textContent = err.message; }
      else toast(err.message, 'error');
    }
  }

  // ---------- Đăng nhập / đăng ký ----------
  const ERRORS = {
    github_off: 'Máy chủ chưa bật đăng nhập bằng GitHub.',
    github_state: 'Phiên đăng nhập GitHub đã hết hạn, hãy thử lại.',
    github_denied: 'GitHub từ chối đăng nhập.',
    github_cancel: 'Bạn đã huỷ đăng nhập trên GitHub.',
    github_secret: 'Cấu hình máy chủ sai: GITHUB_CLIENT_ID hoặc GITHUB_CLIENT_SECRET không đúng (GitHub báo incorrect_client_credentials).',
    github_redirect: 'Cấu hình máy chủ sai: Authorization callback URL của OAuth App phải đúng là ' + location.origin + '/auth/github/callback (GitHub báo redirect_uri_mismatch).',
    github_code: 'Mã đăng nhập GitHub đã hết hạn hoặc đã dùng. Hãy thử lại.',
    github_network: 'Máy chủ không kết nối được tới github.com. Thử lại sau.',
    github_profile: 'Đăng nhập GitHub được nhưng không đọc được hồ sơ. Thử lại sau.',
    github_email_exists: 'Email GitHub này đã có tài khoản Hostify. Hãy đăng nhập bằng mật khẩu rồi liên kết GitHub trong phần Tài khoản.',
    signup_off: 'Hiện không mở đăng ký.',
    disabled: 'Tài khoản đã bị khoá.',
    terms: 'Bạn cần đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư để tiếp tục.',
  };
  const TERMS_ERR = { field: 'terms', message: 'Hãy đánh dấu ô này để đồng ý với Điều khoản và Chính sách.' };
  function authView(mode, q) {
    const isSignup = mode === 'signup';
    const alert = h('div', { class: 'alert error form-alert', role: 'alert', hidden: !q.get('error') }, ERRORS[q.get('error')] || q.get('error') || '');
    const submit = h('button', { class: 'btn primary block lg', type: 'submit' }, isSignup ? 'Tạo tài khoản' : 'Đăng nhập');
    const pw = h('input', { name: 'password', type: 'password', required: true, autocomplete: isSignup ? 'new-password' : 'current-password', minlength: isSignup ? 8 : null });
    const show = h('label', { class: 'check small' }, h('input', { type: 'checkbox', onchange: (e) => { pw.type = e.target.checked ? 'text' : 'password'; } }), 'Hiện mật khẩu');
    const terms = h('input', { type: 'checkbox', name: 'terms', required: true, 'aria-required': 'true' });
    const ghBtn = h('button', { class: 'btn block lg', type: 'button', onclick: () => {
      if (!terms.checked) return fieldError(form, TERMS_ERR);
      location.href = '/auth/github?accept=1';
    } }, icon('github'), 'Tiếp tục với GitHub');
    const form = h('form', { novalidate: true },
      alert,
      isSignup ? h('div', { class: 'field' }, h('label', { for: 'name' }, 'Tên hiển thị'), h('input', { id: 'name', name: 'name', type: 'text', autocomplete: 'name', maxlength: 60 })) : null,
      h('div', { class: 'field' }, h('label', { for: 'email' }, 'Email'), h('input', { id: 'email', name: 'email', type: 'email', required: true, autocomplete: 'email', inputmode: 'email', autofocus: true })),
      h('div', { class: 'field' }, h('label', { for: 'password' }, 'Mật khẩu'), (pw.id = 'password', pw), isSignup ? h('p', { class: 'hint' }, 'Ít nhất 8 ký tự.') : null, show),
      h('div', { class: 'field terms-field' }, h('label', { class: 'check small' }, terms,
        h('span', null, 'Tôi đã đọc và đồng ý với ', h('a', { href: '/terms', target: '_blank', rel: 'noopener' }, 'Điều khoản sử dụng'), ' và ',
          h('a', { href: '/privacy', target: '_blank', rel: 'noopener' }, 'Chính sách quyền riêng tư'), ' của Hostify.'))),
      h('div', { style: 'margin-top:24px' }, submit),
      meta.github ? [h('div', { class: 'divider' }, 'hoặc'), ghBtn] : null,
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      alert.hidden = true;
      if (!terms.checked) return fieldError(form, TERMS_ERR);
      const data = Object.fromEntries(new FormData(form));
      delete data.terms;
      data.acceptTerms = true;
      busy(submit, true);
      try {
        const r = await api('POST', '/api/auth/' + (isSignup ? 'signup' : 'login'), data, { allow401: true });
        me = r.user;
        const next = q.get('next');
        go(next && next.startsWith('/dashboard') ? next : '/dashboard', true);
      } catch (err) { fieldError(form, err); }
      finally { busy(submit, false); }
    });
    return h('div', { class: 'auth-wrap' },
      h('main', { id: 'main', class: 'card auth-card' }, h('div', { class: 'card-body' },
        h('div', { class: 'auth-head' },
          h('a', { class: 'brand', href: '/', 'aria-label': 'Hostify, trang chủ' }, logo()),
          h('h1', null, isSignup ? 'Tạo tài khoản Hostify' : 'Đăng nhập Hostify'),
          h('p', { class: 'muted' }, isSignup ? 'Deploy web tĩnh và serverless function từ GitHub.' : 'Chào mừng trở lại.')),
        form,
        h('p', { class: 'muted small', style: 'text-align:center;margin-top:24px' },
          isSignup ? ['Đã có tài khoản? ', h('a', { href: '/login' }, 'Đăng nhập')]
            : meta.signup ? ['Chưa có tài khoản? ', h('a', { href: '/signup' }, 'Đăng ký miễn phí')] : null),
      )));
  }
  route('/login', (p, q) => authView('login', q), { guest: true });
  route('/signup', (p, q) => authView('signup', q), { guest: true });

  // ---------- Danh sách project ----------
  route('/dashboard', async () => {
    const data = await api('GET', '/api/projects');
    const list = data.projects;
    const canCreate = list.length < data.limit;
    const head = h('div', { class: 'page-head' },
      h('div', null, h('h1', null, 'Project'), h('p', { class: 'muted' }, list.length + '/' + data.limit + ' project · mỗi project có subdomain riêng')),
      canCreate ? h('a', { class: 'btn primary', href: '/dashboard/new' }, icon('plus'), 'Project mới') : h('span', { class: 'muted small' }, 'Đã đủ số project tối đa'));
    let body;
    if (!list.length) {
      body = h('div', { class: 'card' }, h('div', { class: 'empty' },
        icon('rocket'),
        h('h2', null, 'Chưa có project nào'),
        h('p', null, 'Kết nối một repo GitHub hoặc kéo thả thư mục web để có link ngay.'),
        h('a', { class: 'btn primary', href: '/dashboard/new' }, icon('plus'), 'Tạo project đầu tiên')));
    } else {
      body = h('div', { class: 'grid' }, list.map((p) => h('a', { class: 'card project-card', href: '/dashboard/p/' + p.slug },
        h('div', { class: 'title' },
          h('div', { style: 'min-width:0' }, h('h3', { class: 'truncate', text: p.slug }), h('div', { class: 'muted small truncate', text: host(p.url) })),
          h('span', { class: 'spacer' }),
          p.disabled ? h('span', { class: 'badge error', text: 'Bị khoá' }) : p.latest ? stateBadge(p.latest.state) : h('span', { class: 'badge plain', text: 'Chưa deploy' })),
        p.repo ? h('div', { class: 'kv-line' }, icon('github'), h('span', { class: 'truncate', text: p.repo }), icon('branch'), h('span', { text: p.branch })) : h('div', { class: 'kv-line' }, icon('upload'), 'Deploy bằng file tải lên'),
        h('div', { class: 'kv-line' }, p.production ? [h('span', { class: 'truncate', text: p.production.message || (p.production.commit ? p.production.commit.slice(0, 7) : 'Bản tải lên') }), h('span', { class: 'spacer' }), h('span', { text: ago(p.production.readyAt) })] : 'Chưa có bản production'),
      )));
    }
    const view = shell(h('div', { class: 'page' }, head, body), 'projects');
    if (list.some((p) => p.latest && (p.latest.state === 'queued' || p.latest.state === 'building'))) {
      pollTimer = setInterval(() => { if (location.pathname === '/dashboard') render(); }, 4000);
    }
    return view;
  }, { auth: true });

  // ---------- Tạo project ----------
  route('/dashboard/new', async (p, q) => {
    const info = await api('GET', '/api/auth/me');
    const domainList = info.domains && info.domains.length ? info.domains : [info.domain];
    const repos = me.github ? await api('GET', '/api/github/repos').catch(() => ({ repos: [] })) : { repos: [] };
    let mode = q.get('mode') === 'upload' ? 'upload' : 'github';
    let pendingUpload = null;

    const slug = h('input', { id: 'slug', name: 'slug', type: 'text', required: true, autocomplete: 'off', spellcheck: 'false', maxlength: 40, placeholder: 'ten-project', pattern: '[a-z0-9-]{3,40}' });
    const urlPreview = h('p', { class: 'hint' });
    const domainSel = h('select', { id: 'domain', name: 'domain', 'aria-label': 'Domain' }, domainList.map((d) => h('option', { value: d, text: '.' + d })));
    const updateUrl = () => { urlPreview.textContent = 'Link: https://' + (slug.value || 'ten-project') + '.' + domainSel.value; };
    domainSel.addEventListener('change', updateUrl);
    slug.addEventListener('input', () => { slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, ''); updateUrl(); });

    const repo = h('input', { id: 'repo', name: 'repo', type: 'text', placeholder: 'owner/ten-repo hoặc link GitHub (cả link thư mục con)', autocomplete: 'off', spellcheck: 'false', list: repos.repos.length ? 'repo-list' : null });
    const branch = h('input', { id: 'branch', name: 'branch', type: 'text', value: 'main', autocomplete: 'off', spellcheck: 'false' });
    const rootDir = h('input', { id: 'rootDir', name: 'rootDir', type: 'text', placeholder: '(để trống = gốc repo)', autocomplete: 'off', spellcheck: 'false' });
    repo.addEventListener('change', () => {
      // Dán link .../tree/<nhánh>/<thư mục> → tự điền nhánh và thư mục gốc.
      const m = repo.value.trim().match(/github\.com\/([^/]+\/[^/]+)\/(?:tree|blob)\/([^/?#]+)\/?([^?#]*)/i);
      if (m) {
        repo.value = m[1].replace(/\.git$/, '');
        branch.value = decodeURIComponent(m[2]);
        rootDir.value = decodeURIComponent(m[3].replace(/\/+$/, ''));
        if (!slug.value && rootDir.value) { slug.value = rootDir.value.split('/').pop().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); updateUrl(); }
      }
      const r = repos.repos.find((x) => x.fullName === repo.value.trim());
      if (r) branch.value = r.defaultBranch;
      if (!slug.value) { slug.value = (repo.value.split('/').pop() || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); updateUrl(); }
    });

    const ghPanel = h('div', null,
      h('div', { class: 'field' }, h('label', { for: 'repo' }, 'Repo GitHub'), repo,
        repos.repos.length ? h('datalist', { id: 'repo-list' }, repos.repos.map((r) => h('option', { value: r.fullName }, r.private ? 'private' : 'public'))) : null,
        h('p', { class: 'hint' }, me.github ? 'Gõ để chọn repo của bạn (kể cả private).' : ['Repo công khai. Muốn dùng repo private hoặc tự gắn webhook, hãy ', h('a', { href: '/dashboard/account' }, 'liên kết GitHub'), '.'])),
      h('div', { class: 'row', style: 'align-items:start;margin-top:16px' },
        h('div', { class: 'field', style: 'flex:1;min-width:160px' }, h('label', { for: 'branch' }, 'Nhánh production'), branch),
        h('div', { class: 'field', style: 'flex:1;min-width:160px;margin-top:0' }, h('label', { for: 'rootDir' }, 'Thư mục gốc'), rootDir)));

    const upPanel = uploadZone((files) => { pendingUpload = files; });

    const segGh = h('button', { type: 'button', role: 'tab', 'aria-selected': 'true' }, icon('github'), 'Từ GitHub');
    const segUp = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false' }, icon('upload'), 'Tải lên');
    const setMode = (m) => { mode = m; segGh.setAttribute('aria-selected', String(m === 'github')); segUp.setAttribute('aria-selected', String(m === 'upload')); ghPanel.hidden = m !== 'github'; upPanel.hidden = m !== 'upload'; };
    segGh.addEventListener('click', () => setMode('github'));
    segUp.addEventListener('click', () => setMode('upload'));

    const submit = h('button', { class: 'btn primary', type: 'submit' }, icon('rocket'), 'Tạo & deploy');
    const form = h('form', { novalidate: true, class: 'card' },
      h('div', { class: 'card-body' },
        h('div', { class: 'field' }, h('label', { for: 'slug' }, 'Tên project (subdomain)'),
          domainList.length > 1 ? h('div', { class: 'input-group' }, slug, domainSel) : slug, urlPreview),
        h('div', { class: 'field' }, h('span', { class: 'label' }, 'Nguồn mã'), h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Nguồn mã' }, segGh, segUp)),
        h('div', { style: 'margin-top:16px' }, ghPanel, upPanel),
        h('div', { class: 'alert error form-alert', role: 'alert', hidden: true, style: 'margin-top:16px' })),
      h('div', { class: 'card-foot' }, h('p', { class: 'muted small' }, 'Web tĩnh + file trong ', h('code', null, 'api/'), ' thành serverless function.'), h('div', { class: 'row' }, h('a', { class: 'btn', href: '/dashboard' }, 'Huỷ'), submit)));
    updateUrl();
    setMode(mode);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (mode === 'upload' && !pendingUpload) return fieldError(form, { message: 'Hãy chọn thư mục hoặc file .zip để tải lên.' });
      if (mode === 'github' && !repo.value.trim()) return fieldError(form, { field: 'repo', message: 'Nhập repo GitHub, hoặc chọn "Tải lên".' });
      busy(submit, true);
      try {
        const r = await api('POST', '/api/projects', { slug: slug.value, domain: domainSel.value, repo: mode === 'github' ? repo.value : '', branch: branch.value, rootDir: rootDir.value });
        if (mode === 'upload') await uploadDeploy(r.project.slug, pendingUpload);
        toast('Đã tạo project ' + r.project.slug + '.');
        go('/dashboard/p/' + r.project.slug, true);
      } catch (err) { fieldError(form, err); }
      finally { busy(submit, false); }
    });
    return shell(h('div', { class: 'page', style: 'max-width:720px' },
      h('div', { class: 'crumbs' }, h('a', { href: '/dashboard' }, 'Project'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', null, 'Mới')),
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Project mới'), h('p', { class: 'muted' }, 'Web tĩnh chạy luôn. React, Vite, Vue, Svelte, Astro… có package.json thì Hostify tự cài và build. File trong api/ chạy như serverless function.'))),
      form), 'projects');
  }, { auth: true });

  // ---------- Tải lên: thư mục → tar.gz ngay trong trình duyệt ----------
  function uploadZone(onPick) {
    const status = h('p', { class: 'small', 'aria-live': 'polite' });
    const dirInput = h('input', { type: 'file', webkitdirectory: true, multiple: true, hidden: true });
    const zipInput = h('input', { type: 'file', accept: '.zip,.tar,.tgz,.tar.gz,application/zip,application/gzip', hidden: true });
    const pick = (files, label) => { onPick(files); status.textContent = label; status.className = 'small'; };
    dirInput.addEventListener('change', () => {
      const files = Array.from(dirInput.files).map((f) => ({ path: f.webkitRelativePath || f.name, file: f }));
      if (files.length) pick({ files }, describe(files));
    });
    zipInput.addEventListener('change', () => { const f = zipInput.files[0]; if (f) pick({ archive: f }, f.name + ' · ' + bytes(f.size)); });
    const zone = h('div', { class: 'dropzone' },
      icon('upload'),
      h('p', null, h('strong', null, 'Kéo thả thư mục web vào đây')),
      h('p', { class: 'small' }, 'hoặc'),
      h('div', { class: 'row', style: 'justify-content:center' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => dirInput.click() }, icon('folder'), 'Chọn thư mục'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => zipInput.click() }, 'Chọn file .zip')),
      status, dirInput, zipInput);
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('over'));
    zone.addEventListener('drop', async (e) => {
      e.preventDefault();
      zone.classList.remove('over');
      const items = Array.from(e.dataTransfer.items || []);
      const entries = items.map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
      if (entries.length === 1 && entries[0].isFile && /\.(zip|tar|tgz|gz)$/i.test(entries[0].name)) {
        const f = e.dataTransfer.files[0];
        return pick({ archive: f }, f.name + ' · ' + bytes(f.size));
      }
      status.textContent = 'Đang đọc thư mục…';
      const files = [];
      for (const en of entries) await walk(en, '', files);
      if (!files.length) { status.textContent = 'Không đọc được file nào.'; return; }
      pick({ files }, describe(files));
    });
    return zone;
  }
  function describe(files) {
    const kept = files.filter((f) => !skipPath(f.path));
    const total = kept.reduce((s, f) => s + f.file.size, 0);
    return kept.length + ' file · ' + bytes(total) + (kept.length < files.length ? ' (bỏ qua node_modules/.git)' : '');
  }
  function skipPath(p) { return /(^|\/)(node_modules|\.git|\.DS_Store|\.env[^/]*)(\/|$)/.test(p); }
  function walk(entry, prefix, out) {
    return new Promise((resolve) => {
      if (entry.isFile) entry.file((f) => { out.push({ path: prefix + entry.name, file: f }); resolve(); }, () => resolve());
      else if (entry.isDirectory) {
        if (/^(node_modules|\.git)$/.test(entry.name)) return resolve();
        const reader = entry.createReader();
        const all = [];
        const read = () => reader.readEntries(async (batch) => {
          if (!batch.length) { for (const en of all) await walk(en, prefix + entry.name + '/', out); resolve(); }
          else { all.push(...batch); read(); }
        }, () => resolve());
        read();
      } else resolve();
    });
  }

  // Ghi tar (ustar + pax cho tên dài) rồi gzip bằng CompressionStream.
  async function makeTarGz(files) {
    const enc = new TextEncoder();
    const parts = [];
    const header = (name, size, type) => {
      const b = new Uint8Array(512);
      const put = (str, off, len) => { const x = enc.encode(str); b.set(x.subarray(0, len), off); };
      const oct = (n, len) => n.toString(8).padStart(len - 1, '0') + '\0';
      put(name.slice(0, 99), 0, 100);
      put(oct(0o644, 8), 100, 8); put(oct(0, 8), 108, 8); put(oct(0, 8), 116, 8);
      put(oct(size, 12), 124, 12); put(oct(Math.floor(Date.now() / 1000), 12), 136, 12);
      put('        ', 148, 8); b[156] = type.charCodeAt(0); put('ustar\0', 257, 6); put('00', 263, 2);
      let sum = 0; for (let i = 0; i < 512; i++) sum += b[i];
      put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
      return b;
    };
    const pad = (n) => new Uint8Array((512 - (n % 512)) % 512);
    for (const f of files) {
      const path = f.path;
      if (enc.encode(path).length > 99) {
        let rec = ' path=' + path + '\n';
        let len = enc.encode(rec).length;
        len += String(len + String(len).length).length;
        rec = len + rec;
        const data = enc.encode(rec);
        parts.push(header('PaxHeader', data.length, 'x'), data, pad(data.length));
      }
      const buf = new Uint8Array(await f.file.arrayBuffer());
      parts.push(header(path, buf.length, '0'), buf, pad(buf.length));
    }
    parts.push(new Uint8Array(1024));
    const blob = new Blob(parts);
    if (typeof CompressionStream === 'undefined') return blob;
    return new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
  }

  async function uploadDeploy(slug, pick) {
    let body;
    if (pick.archive) body = pick.archive;
    else {
      let files = pick.files.filter((f) => !skipPath(f.path));
      // Chọn thư mục "site/" thì bỏ tiền tố "site/".
      const first = files[0].path.split('/')[0];
      if (files.every((f) => f.path.startsWith(first + '/'))) files = files.map((f) => ({ path: f.path.slice(first.length + 1), file: f.file }));
      body = await makeTarGz(files);
    }
    return api('POST', '/api/projects/' + slug + '/upload', body);
  }

  // ---------- Trang project ----------
  const TABS = [['', 'Tổng quan'], ['deployments', 'Deployments'], ['logs', 'Log function'], ['env', 'Biến môi trường'], ['kv', 'KV'], ['settings', 'Cài đặt']];
  function projectShell(p, tab, content) {
    return shell(h('div', { class: 'page' },
      h('div', { class: 'crumbs' }, h('a', { href: '/dashboard' }, 'Project'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', { text: p.slug })),
      h('div', { class: 'page-head' },
        h('div', { style: 'min-width:0' }, h('h1', { class: 'truncate', text: p.slug }), h('p', null, h('a', { href: p.url, target: '_blank', rel: 'noopener' }, host(p.url), ' ', icon('external')))),
        h('div', { class: 'row' },
          p.repo ? h('a', { class: 'btn', href: 'https://github.com/' + p.repo, target: '_blank', rel: 'noopener' }, icon('github'), h('span', { class: 'hide-sm' }, 'Repo')) : null,
          h('a', { class: 'btn primary', href: p.url, target: '_blank', rel: 'noopener' }, 'Mở trang', icon('external')))),
      p.disabled ? h('div', { class: 'alert error', role: 'alert', style: 'margin-bottom:24px' }, 'Project đang bị quản trị viên khoá' + (p.disabledReason ? ': ' + p.disabledReason : '.')) : null,
      h('nav', { class: 'tabs', 'aria-label': 'Mục project' }, TABS.map(([k, label]) => h('a', { href: '/dashboard/p/' + p.slug + (k ? '/' + k : ''), 'aria-current': tab === k ? 'page' : null }, label))),
      content), 'projects');
  }

  function deployRow(p, d, prodId) {
    return h('li', null,
      h('div', { class: 'grow' },
        h('div', { class: 'row', style: 'gap:8px' },
          h('a', { href: '/dashboard/p/' + p.slug + '/d/' + d.id, class: 'mono', style: 'font-weight:600', text: d.id.slice(0, 8) }),
          stateBadge(d.state),
          d.id === prodId ? h('span', { class: 'badge prod', text: 'Production' }) : null),
        h('div', { class: 'muted small truncate', style: 'margin-top:4px' },
          d.source === 'github' ? [d.message || (d.commit ? d.commit.slice(0, 7) : d.ref), d.ref && !/^[0-9a-f]{40}$/.test(d.ref) ? ' · ' + d.ref : ''] : 'Tải lên thủ công',
          d.functions.length ? ' · ' + d.functions.length + ' function' : '')),
      h('span', { class: 'muted small', title: fullTime(d.createdAt), text: ago(d.createdAt) + (d.createdBy ? ' · ' + d.createdBy : '') }));
  }

  async function deployActions(p, onDone) {
    const up = h('div', { hidden: true, style: 'margin-top:16px' });
    let picked = null;
    const zone = uploadZone((f) => { picked = f; upBtn.disabled = false; });
    const upBtn = h('button', { class: 'btn primary sm', type: 'button', disabled: true }, 'Deploy bản tải lên');
    upBtn.addEventListener('click', async () => {
      busy(upBtn, true);
      try { const r = await uploadDeploy(p.slug, picked); toast('Đã nhận file, đang deploy…'); onDone(r.deployment); }
      catch (e) { toast(e.message, 'error'); }
      finally { busy(upBtn, false); }
    });
    append(up, [zone, h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:12px' }, upBtn)]);
    const ghBtn = p.repo ? h('button', { class: 'btn primary', type: 'button' }, icon('refresh'), 'Deploy lại từ ' + p.branch) : null;
    if (ghBtn) ghBtn.addEventListener('click', async () => {
      busy(ghBtn, true);
      try { const r = await api('POST', '/api/projects/' + p.slug + '/deployments', {}); toast('Đã xếp hàng deploy.'); onDone(r.deployment); }
      catch (e) { toast(e.message, 'error'); }
      finally { busy(ghBtn, false); }
    });
    const toggle = h('button', { class: 'btn', type: 'button', 'aria-expanded': 'false' }, icon('upload'), 'Tải lên thư mục / zip');
    toggle.addEventListener('click', () => { up.hidden = !up.hidden; toggle.setAttribute('aria-expanded', String(!up.hidden)); });
    return h('div', null, h('div', { class: 'row' }, ghBtn, toggle), up);
  }

  route('/dashboard/p/:slug', async ({ slug }) => {
    const [{ project: p, domain }, deps] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/deployments')]);
    const prod = deps.deployments.find((d) => d.id === deps.productionId);
    const latest = deps.deployments[0];
    const goDep = (d) => go('/dashboard/p/' + p.slug + '/d/' + d.id);
    const prodCard = h('section', { class: 'card', 'aria-labelledby': 'prod-h' },
      h('div', { class: 'card-head' }, h('h2', { id: 'prod-h' }, 'Production'), prod ? h('span', { class: 'badge ready', text: 'Đang chạy' }) : h('span', { class: 'badge plain', text: 'Chưa có' })),
      h('div', { class: 'card-body' }, prod ? h('dl', { class: 'meta-grid', style: 'margin:0' },
        h('div', null, h('dt', null, 'Địa chỉ'), h('dd', null, h('a', { href: p.url, target: '_blank', rel: 'noopener', text: host(p.url) }))),
        h('div', null, h('dt', null, 'Nguồn'), h('dd', { text: prod.source === 'github' ? (prod.message || prod.commit.slice(0, 7) || prod.ref) : 'Tải lên thủ công' })),
        h('div', null, h('dt', null, 'Cập nhật'), h('dd', { title: fullTime(prod.readyAt), text: ago(prod.readyAt) })),
        h('div', null, h('dt', null, 'Dung lượng'), h('dd', { text: prod.files + ' file · ' + bytes(prod.bytes) })),
        h('div', null, h('dt', null, 'Serverless function'), h('dd', null, prod.functions.length ? prod.functions.map((f) => h('div', null, h('code', { text: f.route }))) : 'Không có')),
      ) : h('p', { class: 'muted' }, latest && latest.state === 'error' ? 'Lần deploy gần nhất bị lỗi. Xem log để biết nguyên nhân.' : 'Chưa có bản nào chạy. Deploy để có link.')),
      h('div', { class: 'card-foot' }, h('span', { class: 'muted small' }, p.repo ? ['Tự deploy khi push lên ', h('code', { text: p.branch })] : 'Project tải lên thủ công'), null));
    const actions = await deployActions(p, goDep);
    const recent = h('section', { class: 'card', 'aria-labelledby': 'recent-h' },
      h('div', { class: 'card-head' }, h('h2', { id: 'recent-h' }, 'Deploy gần đây'), h('a', { class: 'btn sm ghost', href: '/dashboard/p/' + p.slug + '/deployments' }, 'Xem tất cả')),
      deps.deployments.length ? h('ul', { class: 'list' }, deps.deployments.slice(0, 5).map((d) => deployRow(p, d, deps.productionId))) : h('div', { class: 'empty' }, 'Chưa có deploy nào.'));
    const help = h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Serverless function')),
      h('div', { class: 'card-body stack', style: 'gap:12px' },
        h('p', { class: 'small muted' }, 'Mỗi file trong ', h('code', null, 'api/'), ' là một endpoint. Ví dụ ', h('code', null, 'api/hello.js'), ' → ', h('code', null, '/api/hello'), '.'),
        h('pre', { class: 'log', style: 'border-radius:8px' }, "import { kv } from 'hostify';\n\nexport default async (req) => {\n  const n = await kv.incr('views');\n  return Response.json({ views: n });\n};"),
        h('p', { class: 'small muted' }, 'Giới hạn: mỗi lần chạy tối đa ' + lim('fnTimeout', 30) + ' giây (đặt maxDuration trong hostify.json, tối đa ' + lim('fnMaxTimeout', 120) + ' giây), ' + lim('fnMemoryMb', 256) + ' MB RAM.'),
        h('a', { class: 'small', href: '/docs' }, 'Đọc tài liệu đầy đủ')));
    const view = projectShell(p, '', h('div', { class: 'two-col' }, h('div', { class: 'stack' }, prodCard, h('section', { class: 'card' }, h('div', { class: 'card-body' }, actions)), recent), h('div', { class: 'stack' }, help)));
    if (deps.deployments.some((d) => d.state === 'queued' || d.state === 'building')) pollTimer = setInterval(render, 3000);
    return view;
  }, { auth: true });

  route('/dashboard/p/:slug/deployments', async ({ slug }) => {
    const [{ project: p }, deps] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/deployments')]);
    const view = projectShell(p, 'deployments', h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Tất cả deployment'), h('span', { class: 'muted small' }, 'Giữ lại các bản gần nhất')),
      deps.deployments.length ? h('ul', { class: 'list' }, deps.deployments.map((d) => deployRow(p, d, deps.productionId))) : h('div', { class: 'empty' }, 'Chưa có deploy nào.')));
    if (deps.deployments.some((d) => d.state === 'queued' || d.state === 'building')) pollTimer = setInterval(render, 3000);
    return view;
  }, { auth: true });

  route('/dashboard/p/:slug/d/:id', async ({ slug, id }) => {
    const [{ project: p }, r] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/deployments/' + id)]);
    const d = r.deployment;
    const promote = d.state === 'ready' && !r.isProduction ? h('button', { class: 'btn primary', type: 'button' }, icon('rocket'), 'Đưa lên production') : null;
    if (promote) promote.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Đưa bản này lên production?', text: 'Link chính của project sẽ phục vụ bản ' + d.id.slice(0, 8) + ' ngay lập tức. Bạn có thể đổi lại bất cứ lúc nào.', ok: 'Đưa lên' }))) return;
      busy(promote, true);
      try { await api('POST', '/api/projects/' + slug + '/deployments/' + id + '/promote', {}); toast('Đã đưa lên production.'); render(); }
      catch (e) { toast(e.message, 'error'); busy(promote, false); }
    });
    const del = !r.isProduction && d.state !== 'queued' && d.state !== 'building' ? h('button', { class: 'btn danger', type: 'button' }, icon('trash'), 'Xoá') : null;
    if (del) del.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Xoá deployment này?', text: 'File của bản ' + d.id.slice(0, 8) + ' sẽ bị xoá vĩnh viễn và link xem trước ngừng hoạt động.', ok: 'Xoá', danger: true }))) return;
      try { await api('DELETE', '/api/projects/' + slug + '/deployments/' + id); toast('Đã xoá.'); go('/dashboard/p/' + slug + '/deployments', true); }
      catch (e) { toast(e.message, 'error'); }
    });
    const logBox = h('pre', { class: 'log', tabindex: '0', 'aria-label': 'Log build', text: d.log || '(trống)' });
    const view = projectShell(p, 'deployments', h('div', { class: 'stack' },
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('div', { class: 'row' }, h('h2', { class: 'mono', text: d.id.slice(0, 8) }), stateBadge(d.state), r.isProduction ? h('span', { class: 'badge prod', text: 'Production' }) : null),
          h('div', { class: 'row' }, del, promote)),
        h('div', { class: 'card-body' }, h('dl', { class: 'meta-grid', style: 'margin:0' },
          h('div', null, h('dt', null, 'Link bản này'), h('dd', null, d.state === 'ready' ? h('a', { href: d.url, target: '_blank', rel: 'noopener', text: host(d.url) }) : '—')),
          h('div', null, h('dt', null, 'Nguồn'), h('dd', null, d.source === 'github' ? [p.repo + ' @ ', h('code', { text: d.commit ? d.commit.slice(0, 7) : d.ref })] : 'Tải lên thủ công')),
          d.message ? h('div', null, h('dt', null, 'Commit'), h('dd', { text: d.message })) : null,
          h('div', null, h('dt', null, 'Tạo lúc'), h('dd', { text: fullTime(d.createdAt) })),
          d.state === 'ready' ? h('div', null, h('dt', null, 'Kết quả'), h('dd', { text: d.files + ' file · ' + bytes(d.bytes) })) : null,
          d.functions.length ? h('div', null, h('dt', null, 'Function'), h('dd', null, d.functions.map((f) => h('div', null, h('code', { text: f.route }))))) : null))),
      h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Log build')), logBox)));
    if (d.state === 'queued' || d.state === 'building') pollTimer = setInterval(render, 2000);
    return view;
  }, { auth: true });

  // ---------- Log function ----------
  route('/dashboard/p/:slug/logs', async ({ slug }) => {
    const [{ project: p }, r] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/logs')]);
    const live = h('input', { type: 'checkbox' });
    const list = h('ul', { class: 'list' });
    let newest = r.logs.length ? r.logs[0].id : 0;
    const row = (l) => {
      const ok = l.status < 400;
      const details = l.output ? h('details', { style: 'width:100%' }, h('summary', { class: 'small muted', style: 'cursor:pointer' }, 'Output (' + l.output.split('\n').length + ' dòng)'), h('pre', { class: 'log', style: 'border-radius:8px;margin-top:8px', text: l.output })) : null;
      return h('li', null,
        h('span', { class: 'badge ' + (ok ? 'ready' : 'error'), text: String(l.status) }),
        h('code', { text: l.method }),
        h('span', { class: 'grow truncate mono small', text: l.path }),
        h('span', { class: 'muted small', text: l.durationMs + ' ms' }),
        h('span', { class: 'muted small', title: fullTime(l.ts), text: new Date(l.ts).toLocaleTimeString('vi-VN') }),
        details);
    };
    if (r.logs.length) r.logs.forEach((l) => list.appendChild(row(l)));
    const empty = h('div', { class: 'empty', hidden: r.logs.length > 0 }, icon('log'), 'Chưa có lượt gọi function nào.');
    const clear = h('button', { class: 'btn sm danger', type: 'button' }, 'Xoá log');
    clear.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Xoá toàn bộ log?', text: 'Không khôi phục được.', ok: 'Xoá', danger: true }))) return;
      await api('DELETE', '/api/projects/' + slug + '/logs'); list.replaceChildren(); empty.hidden = false;
    });
    live.addEventListener('change', () => {
      clearInterval(pollTimer);
      if (!live.checked) return;
      pollTimer = setInterval(async () => {
        const n = await api('GET', '/api/projects/' + slug + '/logs?after=' + newest).catch(() => null);
        if (!n || !n.logs.length) return;
        newest = n.logs[0].id;
        empty.hidden = true;
        n.logs.reverse().forEach((l) => list.prepend(row(l)));
      }, 2500);
    });
    return projectShell(p, 'logs', h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Lượt gọi gần đây'), h('div', { class: 'row' }, h('label', { class: 'check small' }, live, 'Tự cập nhật'), clear)),
      list, empty));
  }, { auth: true });

  // ---------- Biến môi trường ----------
  route('/dashboard/p/:slug/env', async ({ slug }) => {
    const [{ project: p }, r] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/env')]);
    const key = h('input', { name: 'key', type: 'text', placeholder: 'API_KEY', autocomplete: 'off', spellcheck: 'false', required: true });
    const value = h('input', { name: 'value', type: 'password', placeholder: 'giá trị', autocomplete: 'off', spellcheck: 'false' });
    const add = h('button', { class: 'btn primary', type: 'submit' }, 'Lưu');
    const form = h('form', { class: 'card-body', novalidate: true },
      h('div', { class: 'row', style: 'align-items:end' },
        h('div', { class: 'field', style: 'flex:1;min-width:160px' }, h('label', null, 'Tên'), key),
        h('div', { class: 'field', style: 'flex:2;min-width:200px;margin-top:0' }, h('label', null, 'Giá trị'), value),
        add),
      h('p', { class: 'hint', style: 'margin-top:8px' }, 'Đọc trong function bằng ', h('code', null, 'process.env.TEN'), '. Áp dụng ngay cho lượt gọi kế tiếp, không cần deploy lại. Giá trị được mã hoá khi lưu.'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      busy(add, true);
      try { await api('PUT', '/api/projects/' + slug + '/env', { key: key.value.trim(), value: value.value }); toast('Đã lưu ' + key.value.trim() + '.'); render(); }
      catch (err) { fieldError(form, err); busy(add, false); }
    });
    const list = r.env.length ? h('ul', { class: 'list' }, r.env.map((v) => {
      const val = h('code', { class: 'truncate', style: 'max-width:100%', text: '••••••••' });
      let shown = false;
      const reveal = h('button', { class: 'btn sm ghost', type: 'button', 'aria-pressed': 'false' }, 'Hiện');
      reveal.addEventListener('click', () => { shown = !shown; val.textContent = shown ? v.value : '••••••••'; reveal.textContent = shown ? 'Ẩn' : 'Hiện'; reveal.setAttribute('aria-pressed', String(shown)); });
      const del = h('button', { class: 'btn sm danger', type: 'button', 'aria-label': 'Xoá ' + v.key }, icon('trash'));
      del.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Xoá biến ' + v.key + '?', ok: 'Xoá', danger: true }))) return;
        await api('DELETE', '/api/projects/' + slug + '/env/' + encodeURIComponent(v.key)); toast('Đã xoá.'); render();
      });
      return h('li', null, h('code', { style: 'font-weight:600', text: v.key }), h('div', { class: 'grow', style: 'display:flex' }, val), h('span', { class: 'muted small hide-sm', text: ago(v.updatedAt) }), reveal, del);
    })) : h('div', { class: 'empty' }, icon('key'), 'Chưa có biến nào.');
    return projectShell(p, 'env', h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Biến môi trường')), form, h('div', { style: 'border-top:1px solid var(--border)' }, list)));
  }, { auth: true });

  // ---------- KV ----------
  route('/dashboard/p/:slug/kv', async ({ slug }, q) => {
    const prefix = q.get('prefix') || '';
    const [{ project: p }, r] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/kv?prefix=' + encodeURIComponent(prefix))]);
    const search = h('input', { type: 'search', placeholder: 'Lọc theo tiền tố key…', value: prefix, 'aria-label': 'Lọc theo tiền tố' });
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter') go('/dashboard/p/' + slug + '/kv' + (search.value ? '?prefix=' + encodeURIComponent(search.value) : ''), true); });
    const editor = h('section', { class: 'card', hidden: true });
    const openEditor = async (k) => {
      let val = '';
      if (k) { try { val = (await api('GET', '/api/projects/' + slug + '/kv/item?key=' + encodeURIComponent(k))).value; } catch (e) { return toast(e.message, 'error'); } }
      try { val = JSON.stringify(JSON.parse(val), null, 2); } catch (e) { /* giữ nguyên */ }
      const kIn = h('input', { name: 'key', type: 'text', value: k || '', readonly: Boolean(k), spellcheck: 'false' });
      const vIn = h('textarea', { name: 'value', spellcheck: 'false' });
      vIn.value = val || '""';
      const save = h('button', { class: 'btn primary', type: 'submit' }, 'Lưu');
      const f = h('form', { novalidate: true },
        h('div', { class: 'card-head' }, h('h2', null, k ? 'Sửa key' : 'Thêm key'), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { editor.hidden = true; } }, 'Đóng')),
        h('div', { class: 'card-body' }, h('div', { class: 'field' }, h('label', null, 'Key'), kIn), h('div', { class: 'field' }, h('label', null, 'Giá trị (JSON)'), vIn)),
        h('div', { class: 'card-foot' }, h('span', { class: 'hint' }, 'Chuỗi phải đặt trong dấu ngoặc kép.'), save));
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); busy(save, true);
        try { await api('PUT', '/api/projects/' + slug + '/kv/item', { key: kIn.value, value: vIn.value }); toast('Đã lưu.'); render(); }
        catch (err) { fieldError(f, err); busy(save, false); }
      });
      editor.replaceChildren(f); editor.hidden = false; (k ? vIn : kIn).focus();
    };
    const pct = Math.min(100, Math.round((r.usage.bytes / r.usage.quota) * 100));
    const list = r.keys.length ? h('ul', { class: 'list' }, r.keys.map((k) => {
      const del = h('button', { class: 'btn sm danger', type: 'button', 'aria-label': 'Xoá ' + k.key }, icon('trash'));
      del.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Xoá key này?', text: k.key, ok: 'Xoá', danger: true }))) return;
        await api('DELETE', '/api/projects/' + slug + '/kv/item?key=' + encodeURIComponent(k.key)); render();
      });
      return h('li', null,
        h('button', { class: 'btn sm ghost grow', type: 'button', style: 'justify-content:flex-start;min-width:0', onclick: () => openEditor(k.key) }, h('code', { class: 'truncate', text: k.key })),
        h('span', { class: 'muted small', text: bytes(k.size) }),
        h('span', { class: 'muted small hide-sm', text: k.expiresAt ? 'hết hạn ' + new Date(k.expiresAt).toLocaleString('vi-VN') : ago(k.updatedAt) }),
        del);
    })) : h('div', { class: 'empty' }, icon('database'), prefix ? 'Không có key nào khớp.' : 'KV đang trống. Function ghi dữ liệu bằng kv.set().');
    return projectShell(p, 'kv', h('div', { class: 'stack' }, editor, h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('div', null, h('h2', null, 'KV store'), h('p', { class: 'muted small', text: r.usage.keys + ' key · ' + bytes(r.usage.bytes) + ' / ' + bytes(r.usage.quota) + ' (' + pct + '%)' })),
        h('button', { class: 'btn sm', type: 'button', onclick: () => openEditor(null) }, icon('plus'), 'Thêm key')),
      h('div', { class: 'card-body', style: 'padding-bottom:12px' }, search),
      list,
      r.cursor ? h('div', { class: 'card-foot' }, h('span', { class: 'muted small' }, 'Còn nữa, hãy lọc theo tiền tố để thu hẹp.')) : null)));
  }, { auth: true });

  // ---------- Cài đặt project ----------
  route('/dashboard/p/:slug/settings', async ({ slug }) => {
    const r = await api('GET', '/api/projects/' + slug);
    const p = r.project;

    // ---- Domain: subdomain + domain gốc ----
    const subInput = h('input', { name: 'slug', type: 'text', value: p.slug, required: true, maxlength: 40, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Subdomain' });
    const domainList = r.domains && r.domains.length ? r.domains : [r.domain];
    const domSel = h('select', { name: 'domain', 'aria-label': 'Domain gốc' }, domainList.map((d) => h('option', { value: d, text: '.' + d, selected: d === p.domain })));
    const domPreview = h('p', { class: 'hint' });
    const updDom = () => { domPreview.textContent = 'Link mới: https://' + (subInput.value || p.slug) + '.' + domSel.value; };
    subInput.addEventListener('input', () => { subInput.value = subInput.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, ''); updDom(); });
    domSel.addEventListener('change', updDom);
    updDom();
    const saveDom = h('button', { class: 'btn primary', type: 'submit' }, 'Đổi domain');
    const domForm = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Domain')),
      h('div', { class: 'card-body' },
        h('div', { class: 'field' }, h('label', null, 'Subdomain'), h('div', { class: 'input-group' }, subInput, domainList.length > 1 ? domSel : h('span', { class: 'addon', text: '.' + domainList[0] })), domPreview,
          h('p', { class: 'hint' }, 'Đổi xong link cũ ngừng hoạt động. Đổi domain gốc thì link ở domain cũ tự chuyển sang domain mới.'))),
      h('div', { class: 'card-foot' }, h('span'), saveDom));
    domForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (subInput.value === p.slug && domSel.value === p.domain) return toast('Không có gì thay đổi.');
      const ok = await confirmDialog({ title: 'Đổi domain?', text: 'Link mới: ' + domPreview.textContent.replace('Link mới: ', '') + '. Link hiện tại ' + host(p.url) + (subInput.value !== p.slug ? ' sẽ ngừng hoạt động.' : ' sẽ chuyển hướng sang link mới.'), ok: 'Đổi domain' });
      if (!ok) return;
      busy(saveDom, true);
      try {
        const res = await api('PATCH', '/api/projects/' + slug, { slug: subInput.value, domain: domSel.value });
        toast('Đã đổi domain.');
        go('/dashboard/p/' + res.project.slug + '/settings', true);
      } catch (err) { fieldError(domForm, err); }
      finally { busy(saveDom, false); }
    });

    // ---- Domain riêng ----
    const customBox = h('div', { class: 'stack', style: 'gap:12px' });
    const drawCustom = (list) => {
      customBox.replaceChildren(...(list.length ? list.map((c) => {
        const verify = h('button', { class: 'btn sm', type: 'button' }, 'Kiểm tra');
        const del = h('button', { class: 'btn sm ghost', type: 'button' }, 'Gỡ');
        verify.addEventListener('click', async () => {
          busy(verify, true);
          try { const res = await api('POST', '/api/projects/' + slug + '/domains/' + encodeURIComponent(c.host) + '/verify', {}); toast('Đã xác minh ' + c.host + '.'); drawCustom(res.customDomains); }
          catch (err) { toast(err.message, 'error'); } finally { busy(verify, false); }
        });
        del.addEventListener('click', async () => {
          if (!(await confirmDialog({ title: 'Gỡ ' + c.host + '?', text: 'Domain này sẽ ngừng trỏ tới project.', ok: 'Gỡ', danger: true }))) return;
          const res = await api('DELETE', '/api/projects/' + slug + '/domains/' + encodeURIComponent(c.host)); drawCustom(res.customDomains);
        });
        return h('div', { class: 'custom-domain' },
          h('div', { class: 'row' }, h('b', { class: 'mono grow truncate', text: c.host }), c.verified ? h('span', { class: 'badge ready', text: 'Đang hoạt động' }) : h('span', { class: 'badge plain', text: 'Chờ xác minh' }), c.verified ? null : verify, del),
          c.verified ? null : h('div', { class: 'dns-steps small' },
            h('p', { class: 'muted' }, '1. Thêm bản ghi TXT để xác minh bạn sở hữu domain:'),
            h('div', { class: 'dns-row' }, h('span', { class: 'muted', text: 'TXT' }), h('code', { text: c.txtName }), h('code', { text: c.txtValue }), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => copy(c.txtValue) }, icon('copy'), h('span', { class: 'sr-only' }, 'Sao chép'))),
            h('p', { class: 'muted' }, '2. Trỏ domain về Hostify (bật proxy Cloudflare):'),
            h('div', { class: 'dns-row' }, h('span', { class: 'muted', text: 'CNAME' }), h('code', { text: c.host }), h('code', { text: host(p.url) })),
            h('p', { class: 'muted' }, 'Rồi bấm Kiểm tra. CNAME tới domain Cloudflare khác tài khoản có thể bị chặn; khi đó nhờ admin hướng dẫn trỏ thẳng về server.')));
      }) : [h('p', { class: 'muted small' }, 'Chưa có domain riêng.')]));
    };
    drawCustom(p.customDomains || []);
    const newHost = h('input', { type: 'text', placeholder: 'www.ten-ban.com', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Domain riêng' });
    const addHost = h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Thêm');
    const customForm = h('form', { class: 'row', novalidate: true, style: 'flex-wrap:nowrap' }, newHost, addHost);
    customForm.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(addHost, true);
      try { const res = await api('POST', '/api/projects/' + slug + '/domains', { host: newHost.value }); newHost.value = ''; drawCustom(res.customDomains); }
      catch (err) { toast(err.message, 'error'); } finally { busy(addHost, false); }
    });
    const custom = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Domain riêng')),
      h('div', { class: 'card-body stack', style: 'gap:16px' }, h('p', { class: 'muted small' }, 'Gắn domain bạn sở hữu (vd www.ten-ban.com) vào project.'), customForm, customBox));

    // ---- Build ----
    const buildCard = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Build'), r.canBuild ? h('span', { class: 'badge ready', text: 'Được phép' }) : h('span', { class: 'badge plain', text: 'Chưa bật' })),
      h('div', { class: 'card-body stack', style: 'gap:8px' },
        h('p', { class: 'small muted' }, 'Repo có package.json với script build (React, Vite, Vue, Svelte, Astro, Next export, Angular…) sẽ được cài và build tự động, tối đa ' + lim('buildMinutes', 15) + ' phút. Biến môi trường của project (vd VITE_API_URL) dùng được lúc build.'),
        r.canBuild ? null : h('p', { class: 'small' }, 'Tài khoản của bạn chưa được bật build trên server. Nhờ admin bật, hoặc build sẵn bằng GitHub Actions.'),
        h('a', { class: 'small', href: '/docs#d-build' }, 'Cách cấu hình build')));
    const repo = h('input', { name: 'repo', type: 'text', value: p.repo, placeholder: 'owner/ten-repo', spellcheck: 'false' });
    const branch = h('input', { name: 'branch', type: 'text', value: p.branch, spellcheck: 'false' });
    const rootDir = h('input', { name: 'rootDir', type: 'text', value: p.rootDir, placeholder: '(gốc repo)', spellcheck: 'false' });
    const auto = h('input', { type: 'checkbox', checked: p.autoDeploy });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Lưu thay đổi');
    const git = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Git')),
      h('div', { class: 'card-body' },
        h('div', { class: 'field' }, h('label', null, 'Repo GitHub'), repo, h('p', { class: 'hint' }, 'Để trống nếu chỉ deploy bằng file tải lên.')),
        h('div', { class: 'row', style: 'align-items:start;margin-top:16px' },
          h('div', { class: 'field', style: 'flex:1;min-width:160px' }, h('label', null, 'Nhánh production'), branch),
          h('div', { class: 'field', style: 'flex:1;min-width:160px;margin-top:0' }, h('label', null, 'Thư mục gốc'), rootDir)),
        h('label', { class: 'check', style: 'margin-top:16px' }, auto, h('span', null, 'Tự deploy khi push', h('br'), h('span', { class: 'hint' }, 'Push lên nhánh production → cập nhật link chính. Nhánh khác → tạo bản xem trước.')))),
      h('div', { class: 'card-foot' }, h('span'), save));
    git.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(save, true);
      try {
        const res = await api('PATCH', '/api/projects/' + slug, { repo: repo.value, branch: branch.value, rootDir: rootDir.value, autoDeploy: auto.checked });
        toast(res.webhook && res.webhook.auto ? 'Đã lưu và gắn webhook GitHub.' : 'Đã lưu.');
      } catch (err) { fieldError(git, err); }
      finally { busy(save, false); }
    });

    const secretRow = (label, value, what, hint) => {
      const code = h('code', { class: 'truncate', style: 'flex:1;min-width:0;display:block;padding:8px', text: value });
      const rotate = h('button', { class: 'btn sm', type: 'button' }, 'Tạo mới');
      rotate.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Tạo ' + label.toLowerCase() + ' mới?', text: 'Giá trị cũ sẽ ngừng hoạt động ngay.', ok: 'Tạo mới' }))) return;
        await api('POST', '/api/projects/' + slug + '/rotate-secrets', { what }); toast('Đã tạo mới.'); render();
      });
      return h('div', { class: 'field' }, h('label', null, label), h('div', { class: 'row', style: 'flex-wrap:nowrap' }, code, h('button', { class: 'btn sm', type: 'button', onclick: () => copy(value) }, icon('copy'), h('span', { class: 'sr-only' }, 'Sao chép')), what ? rotate : null), hint ? h('p', { class: 'hint' }, hint) : null);
    };
    const autoHook = me.github && p.repo ? h('button', { class: 'btn sm', type: 'button' }, icon('github'), 'Tự gắn webhook vào repo') : null;
    if (autoHook) autoHook.addEventListener('click', async () => {
      busy(autoHook, true);
      try { await api('POST', '/api/projects/' + slug + '/webhook', {}); toast('Đã gắn webhook.'); } catch (e) { toast(e.message, 'error'); }
      finally { busy(autoHook, false); }
    });
    const hooks = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Webhook & deploy hook'), autoHook),
      h('div', { class: 'card-body' },
        h('p', { class: 'muted small', style: 'margin-bottom:16px' }, 'Muốn tự deploy khi push mà chưa liên kết GitHub: vào repo → Settings → Webhooks → Add webhook, dán Payload URL và Secret dưới đây, Content type chọn application/json, sự kiện "Just the push event".'),
        secretRow('Payload URL', r.webhookUrl),
        h('div', { style: 'margin-top:16px' }, secretRow('Secret', p.webhookSecret, 'webhookSecret')),
        h('div', { style: 'margin-top:16px' }, secretRow('Deploy hook', r.deployHookUrl, 'deployHook', 'Gửi POST tới URL này (vd từ cron hoặc CI) để deploy lại nhánh production.'))));

    const danger = h('section', { class: 'card danger-zone' },
      h('div', { class: 'card-head' }, h('h2', null, 'Xoá project')),
      h('div', { class: 'card-body' }, h('p', { class: 'muted' }, 'Xoá vĩnh viễn project, toàn bộ deployment, biến môi trường, KV và log. Link ' + host(p.url) + ' sẽ ngừng hoạt động.')),
      h('div', { class: 'card-foot' }, h('span'), h('button', {
        class: 'btn danger solid', type: 'button',
        onclick: async () => {
          const ok = await confirmDialog({ title: 'Xoá project ' + p.slug + '?', text: 'Hành động này không hoàn tác được.', typeToConfirm: p.slug, ok: 'Xoá vĩnh viễn', danger: true });
          if (!ok) return;
          try { await api('DELETE', '/api/projects/' + slug, { confirm: ok }); toast('Đã xoá project.'); go('/dashboard', true); } catch (e) { toast(e.message, 'error'); }
        },
      }, 'Xoá project…')));
    return projectShell(p, 'settings', h('div', { class: 'stack', style: 'max-width:760px' }, domForm, custom, git, buildCard, hooks, danger));
  }, { auth: true });

  // ---------- Tài khoản ----------
  route('/dashboard/account', async (p, q) => {
    const sessions = (await api('GET', '/api/auth/sessions')).sessions;
    const msg = q.get('linked') === 'github' ? h('div', { class: 'alert success', role: 'status' }, 'Đã liên kết GitHub.')
      : q.get('error') === 'github_taken' ? h('div', { class: 'alert error', role: 'alert' }, 'Tài khoản GitHub này đã gắn với một tài khoản Hostify khác.') : null;

    const name = h('input', { name: 'name', type: 'text', value: me.name, maxlength: 60, autocomplete: 'name' });
    const email = h('input', { name: 'email', type: 'email', value: me.email || '', autocomplete: 'email' });
    const saveProfile = h('button', { class: 'btn primary', type: 'submit' }, 'Lưu');
    const profile = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Hồ sơ')),
      h('div', { class: 'card-body' }, h('div', { class: 'field' }, h('label', null, 'Tên hiển thị'), name), h('div', { class: 'field' }, h('label', null, 'Email'), email)),
      h('div', { class: 'card-foot' }, h('span', { class: 'muted small' }, 'Tham gia ' + new Date(me.createdAt).toLocaleDateString('vi-VN')), saveProfile));
    profile.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(saveProfile, true);
      try { me = (await api('PATCH', '/api/auth/me', { name: name.value, email: email.value })).user; toast('Đã lưu hồ sơ.'); }
      catch (err) { fieldError(profile, err); }
      finally { busy(saveProfile, false); }
    });

    const cur = h('input', { name: 'current', type: 'password', autocomplete: 'current-password' });
    const nxt = h('input', { name: 'next', type: 'password', autocomplete: 'new-password', minlength: 8 });
    const savePw = h('button', { class: 'btn primary', type: 'submit' }, me.hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu');
    const pwForm = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Mật khẩu')),
      h('div', { class: 'card-body' },
        me.hasPassword ? h('div', { class: 'field' }, h('label', null, 'Mật khẩu hiện tại'), cur) : h('p', { class: 'muted small', style: 'margin-bottom:16px' }, 'Bạn đang đăng nhập bằng GitHub. Đặt mật khẩu để có thể đăng nhập bằng email.'),
        h('div', { class: 'field' }, h('label', null, 'Mật khẩu mới'), nxt, h('p', { class: 'hint' }, 'Ít nhất 8 ký tự. Các thiết bị khác sẽ bị đăng xuất.'))),
      h('div', { class: 'card-foot' }, h('span'), savePw));
    pwForm.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(savePw, true);
      try { await api('POST', '/api/auth/password', { current: cur.value, next: nxt.value }); toast('Đã cập nhật mật khẩu.'); me.hasPassword = true; render(); }
      catch (err) { fieldError(pwForm, err); busy(savePw, false); }
    });

    const gh = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'GitHub')),
      h('div', { class: 'card-body' }, me.github
        ? h('div', { class: 'row' }, icon('github'), h('span', null, 'Đã liên kết ', h('strong', { text: '@' + me.github })), h('span', { class: 'spacer' }),
          h('a', { class: 'btn sm', href: '/auth/github' }, 'Cấp lại quyền'),
          h('button', { class: 'btn sm danger', type: 'button', onclick: async () => {
            if (!(await confirmDialog({ title: 'Gỡ liên kết GitHub?', text: 'Repo private sẽ không deploy được nữa cho đến khi liên kết lại.', ok: 'Gỡ', danger: true }))) return;
            try { await api('DELETE', '/api/auth/github', {}); me.github = null; toast('Đã gỡ GitHub.'); render(); } catch (e) { toast(e.message, 'error'); }
          } }, 'Gỡ'))
        : meta.github ? h('div', { class: 'row' }, h('p', { class: 'muted grow' }, 'Liên kết để deploy repo private và tự gắn webhook.'), h('a', { class: 'btn', href: '/auth/github' }, icon('github'), 'Liên kết GitHub'))
          : h('p', { class: 'muted' }, 'Máy chủ chưa bật GitHub OAuth. Repo công khai vẫn deploy được bình thường.')));

    const sessList = h('ul', { class: 'list' }, sessions.map((s) => h('li', null,
      h('div', { class: 'grow' }, h('div', { class: 'truncate small', text: s.userAgent || 'Thiết bị không rõ' }), h('div', { class: 'muted small', text: 'Hoạt động ' + ago(s.lastSeen) })),
      s.current ? h('span', { class: 'badge ready', text: 'Thiết bị này' }) : null)));
    const sess = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Phiên đăng nhập'), h('span', { class: 'muted small', text: sessions.length + ' thiết bị' })),
      sessList,
      h('div', { class: 'card-foot' },
        h('button', { class: 'btn sm', type: 'button', disabled: sessions.length < 2, onclick: async () => { await api('POST', '/api/auth/logout-all', { keepCurrent: true }); toast('Đã đăng xuất các thiết bị khác.'); render(); } }, 'Đăng xuất thiết bị khác'),
        h('button', { class: 'btn sm danger', type: 'button', onclick: async () => {
          if (!(await confirmDialog({ title: 'Đăng xuất khỏi mọi thiết bị?', text: 'Bạn sẽ phải đăng nhập lại ở tất cả thiết bị, kể cả thiết bị này.', ok: 'Đăng xuất tất cả', danger: true }))) return;
          await api('POST', '/api/auth/logout-all', {}); me = null; go('/login', true);
        } }, icon('logout'), 'Đăng xuất mọi nơi')));

    const delPw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Mật khẩu để xác nhận' });
    const danger = h('section', { class: 'card danger-zone' },
      h('div', { class: 'card-head' }, h('h2', null, 'Xoá tài khoản')),
      h('div', { class: 'card-body' }, h('p', { class: 'muted', style: 'margin-bottom:12px' }, 'Xoá vĩnh viễn tài khoản cùng mọi project, deployment, KV và log.'), me.hasPassword ? h('div', { class: 'field' }, h('label', null, 'Nhập mật khẩu để xác nhận'), delPw) : null),
      h('div', { class: 'card-foot' }, h('span'), h('button', { class: 'btn danger solid', type: 'button', onclick: async () => {
        if (!(await confirmDialog({ title: 'Xoá tài khoản vĩnh viễn?', text: 'Không thể hoàn tác.', typeToConfirm: 'xoa tai khoan', ok: 'Xoá tài khoản', danger: true }))) return;
        try { await api('DELETE', '/api/auth/me', { password: delPw.value }); me = null; toast('Đã xoá tài khoản.'); location.href = '/'; } catch (e) { toast(e.message, 'error'); }
      } }, 'Xoá tài khoản…')));

    return shell(h('div', { class: 'page', style: 'max-width:760px' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Tài khoản'), h('p', { class: 'muted', text: me.email || '@' + me.github }))),
      h('div', { class: 'stack' }, msg, profile, gh, pwForm, sess, danger)), 'account');
  }, { auth: true });

  // ---------- Quản trị ----------
  route('/dashboard/admin', async () => {
    if (!me.admin) throw new Error('Chỉ dành cho quản trị viên.');
    const r = await api('GET', '/api/admin/overview');
    const stat = (label, v) => h('div', { class: 'card card-body' }, h('div', { class: 'muted small', text: label }), h('div', { style: 'font-size:1.5rem;font-weight:700', text: String(v) }));
    const projRows = r.projects.map((p) => {
      const btn = h('button', { class: 'btn sm ' + (p.disabled ? '' : 'danger'), type: 'button' }, p.disabled ? 'Mở khoá' : 'Khoá');
      btn.addEventListener('click', async () => {
        let reason = '';
        if (!p.disabled) { reason = window.prompt('Lý do khoá (hiển thị cho chủ project):', 'Vi phạm điều khoản') ; if (reason === null) return; }
        await api('POST', '/api/admin/projects/' + p.slug + '/disable', { disabled: !p.disabled, reason }); render();
      });
      return h('tr', null, h('td', null, h('a', { href: p.url, target: '_blank', rel: 'noopener', text: p.slug })), h('td', { text: p.owner || '' }), h('td', { text: p.repo || 'upload' }), h('td', null, p.disabled ? h('span', { class: 'badge error', text: 'Khoá' }) : p.latest ? stateBadge(p.latest.state) : '—'), h('td', null, btn));
    });
    const userRows = r.users.map((u) => {
      const btn = u.id === me.id ? null : h('button', { class: 'btn sm ' + (u.disabled ? '' : 'danger'), type: 'button' }, u.disabled ? 'Mở khoá' : 'Khoá');
      if (btn) btn.addEventListener('click', async () => { await api('POST', '/api/admin/users/' + u.id + '/disable', { disabled: !u.disabled }); render(); });
      // Quyền build: admin luôn có; khi build chạy trong sandbox (hoặc BUILD_FOR=all) thì ai cũng có.
      const buildToggle = u.admin || r.buildEveryone || r.buildFor === 'off'
        ? h('span', { class: 'muted small', text: u.canBuild ? 'Có' : 'Không' })
        : h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: u.canBuild, onchange: async (e) => { await api('POST', '/api/admin/users/' + u.id + '/build', { canBuild: e.target.checked }); toast(e.target.checked ? 'Đã cho phép build.' : 'Đã tắt build.'); } }), 'Cho build');
      return h('tr', null, h('td', { text: u.email || '@' + u.github_login }), h('td', { text: String(u.projects) }), h('td', { text: new Date(u.created_at).toLocaleDateString('vi-VN') }), h('td', null, buildToggle), h('td', null, u.disabled ? h('span', { class: 'badge error', text: 'Khoá' }) : h('span', { class: 'badge ready', text: 'Hoạt động' })), h('td', null, btn));
    });
    // ---- Domain gốc ----
    const domRows = r.domains.map((d) => {
      const del = d.isDefault ? h('span', { class: 'muted small', text: 'Mặc định' }) : h('button', { class: 'btn sm danger', type: 'button' }, 'Xoá');
      if (!d.isDefault) del.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Xoá domain ' + d.name + '?', text: d.projects + ' project đang dùng domain này sẽ chuyển về domain mặc định.', ok: 'Xoá', danger: true }))) return;
        await api('DELETE', '/api/admin/domains/' + encodeURIComponent(d.name)); toast('Đã xoá.'); render();
      });
      return h('tr', null, h('td', null, h('code', { text: '*.' + d.name })), h('td', { text: String(d.projects) }), h('td', null, del));
    });
    const newDom = h('input', { type: 'text', placeholder: 'vd onlinehost.cc.cd', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Domain mới' });
    const addDom = h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Thêm domain');
    const domForm = h('form', { class: 'row', novalidate: true, style: 'flex-wrap:nowrap' }, newDom, addDom);
    domForm.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(addDom, true);
      try { await api('POST', '/api/admin/domains', { domain: newDom.value }); toast('Đã thêm domain.'); render(); }
      catch (err) { toast(err.message, 'error'); } finally { busy(addDom, false); }
    });
    const domCard = h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Domain cho project')),
      h('div', { class: 'card-body stack', style: 'gap:16px' },
        h('p', { class: 'muted small' }, 'Người dùng chọn một trong các domain này khi tạo hoặc sửa project. Mỗi domain cần bản ghi DNS * và @ trỏ về server (proxy Cloudflare + Origin Rule đổi port như domain hiện có).'),
        domForm),
      h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Domain', 'Project', ''].map((x) => h('th', { text: x })))), h('tbody', null, domRows))));
    return shell(h('div', { class: 'page' },
      h('div', { class: 'page-head' }, h('h1', null, 'Quản trị')),
      h('div', { class: 'meta-grid', style: 'margin-bottom:24px' }, stat('Người dùng', r.stats.users), stat('Project', r.stats.projects), stat('Dung lượng deploy', bytes(r.stats.storage)), stat('Lượt gọi function 24h', r.stats.invocations24h)),
      h('div', { class: 'stack' },
        h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Project')), h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Tên', 'Chủ', 'Nguồn', 'Trạng thái', ''].map((x) => h('th', { text: x })))), h('tbody', null, projRows)))),
        domCard,
        h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Người dùng'), h('span', { class: 'muted small', text: r.sandbox && r.sandbox.ready ? 'Build chạy trong sandbox, ai cũng build được' : 'Sandbox build: ' + (r.sandbox ? r.sandbox.reason : '?') })), h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Tài khoản', 'Project', 'Tham gia', 'Build', 'Trạng thái', ''].map((x) => h('th', { text: x })))), h('tbody', null, userRows)))))), 'admin');
  }, { auth: true });

  // ---------- Khởi động ----------
  api('GET', '/api/auth/me', undefined, { allow401: true }).then((r) => {
    me = r.user;
    meta = r;
    render();
  }).catch((e) => {
    document.getElementById('app').replaceChildren(h('div', { class: 'page' }, h('div', { class: 'alert error', role: 'alert' }, e.message)));
  });
})();
