/* Hostify dashboard — no framework, no build step. All user content is set via textContent. */
(function () {
  'use strict';

  // ---------- DOM helpers ----------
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
    try { res = await fetch(url, init); } catch (e) { throw Object.assign(new Error('Could not reach the server.'), { network: true }); }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401 && !opts.allow401) { go('/login?next=' + encodeURIComponent(location.pathname)); throw new Error('Please sign in.'); }
    if (!res.ok) throw Object.assign(new Error((data && data.error) || 'Error ' + res.status), { status: res.status, field: data && data.field });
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
      const input = opts.typeToConfirm ? h('input', { type: 'text', autocomplete: 'off', 'aria-label': 'Type to confirm' }) : null;
      const ok = h('button', { class: 'btn ' + (opts.danger ? 'danger solid' : 'primary'), type: 'submit', disabled: Boolean(input) }, opts.ok || 'Confirm');
      const dlg = h('dialog', { 'aria-labelledby': 'dlg-t' },
        h('form', { method: 'dialog' },
          h('div', { class: 'card-body' },
            h('h2', { id: 'dlg-t', text: opts.title }),
            opts.text ? h('p', { class: 'muted', text: opts.text }) : null,
            input ? h('div', { class: 'field' }, h('label', null, 'Type ', h('code', { text: opts.typeToConfirm }), ' to confirm'), input) : null,
          ),
          h('div', { class: 'card-foot' }, h('span'), h('div', { class: 'row' },
            h('button', { class: 'btn', type: 'button', onclick: () => { dlg.close(); } }, 'Cancel'), ok)),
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
    try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch (e) { toast('Could not copy. Select the text and copy it manually.', 'error'); }
  }

  // ---------- Formatting ----------
  function ago(ts) {
    if (!ts) return '—';
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + 'm ago';
    if (s < 86400) return Math.round(s / 3600) + 'h ago';
    if (s < 86400 * 30) return Math.round(s / 86400) + 'd ago';
    return new Date(ts).toLocaleDateString('en-US');
  }
  const fullTime = (ts) => (ts ? new Date(ts).toLocaleString('en-US') : '');
  function bytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }
  const STATE = { ready: 'Ready', error: 'Error', building: 'Building', queued: 'Queued' };
  const stateBadge = (s) => h('span', { class: 'badge ' + s, text: STATE[s] || s });
  const host = (url) => url.replace(/^https?:\/\//, '');

  // ---------- State ----------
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

  // Auto refresh (polling): re-render but keep the scroll position of the page and of log boxes.
  const refresh = () => render({ keepScroll: true });

  async function render(opts = {}) {
    clearInterval(pollTimer);
    pollTimer = null;
    const keep = opts.keepScroll ? { y: window.scrollY, boxes: [...document.querySelectorAll('pre.log')].map((b) => ({ top: b.scrollTop, bottom: b.scrollHeight - b.scrollTop - b.clientHeight < 24 })) } : null;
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
      if (keep) {
        root.querySelectorAll('pre.log').forEach((b, i) => { const k = keep.boxes[i]; if (k) b.scrollTop = k.bottom ? b.scrollHeight : k.top; });
        window.scrollTo(0, keep.y);
      } else window.scrollTo(0, 0);
      const h1 = root.querySelector('h1');
      document.title = (h1 ? h1.textContent + ' · ' : '') + 'Hostify';
      return;
    }
    document.getElementById('app').replaceChildren(shell(h('div', { class: 'page' }, h('h1', null, 'Page not found'), h('p', { class: 'muted' }, h('a', { href: '/dashboard' }, 'Back to projects')))));
  }

  // ---------- Khung ----------
  function initials(u) {
    const s = (u.name || u.email || u.github || '?').trim();
    return s.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  }
  function shell(content, active) {
    const pop = h('div', { class: 'menu-pop', role: 'menu', hidden: true });
    const btn = h('button', { class: 'menu-btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Account' }, h('span', { class: 'avatar', text: me ? initials(me) : '?' }));
    if (me) {
      append(pop, [
        h('div', { class: 'who' }, h('div', { style: 'font-weight:600', text: me.name || me.github || 'Account' }), h('div', { class: 'muted truncate', text: me.email || ('@' + me.github) })),
        h('a', { href: '/dashboard', role: 'menuitem' }, icon('folder'), 'Projects'),
        h('a', { href: '/dashboard/account', role: 'menuitem' }, icon('user'), 'Account'),
        me.admin ? h('a', { href: '/dashboard/admin', role: 'menuitem' }, icon('shield'), 'Admin') : null,
        h('hr'),
        h('button', { role: 'menuitem', type: 'button', onclick: logout }, icon('logout'), 'Sign out'),
      ]);
    }
    const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); });
    document.addEventListener('click', close, { once: true });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    const navLink = (href, label, key) => h('a', { href, 'aria-current': active === key ? 'page' : null }, label);
    return h('div', null,
      h('header', { class: 'topbar' }, h('div', { class: 'topbar-inner' },
        h('a', { class: 'brand', href: '/', 'aria-label': 'Hostify home' }, logo(), h('span', { class: 'hide-sm' }, 'Hostify')),
        h('nav', { class: 'nav', 'aria-label': 'Main' },
          navLink('/dashboard', 'Projects', 'projects'),
          navLink('/dashboard/account', 'Account', 'account'),
          me && me.admin ? navLink('/dashboard/admin', 'Admin', 'admin') : null),
        h('div', { class: 'spacer' }),
        h('a', { class: 'btn sm ghost hide-sm', href: '/docs' }, 'Docs'),
        h('div', { class: 'menu' }, btn, pop),
      )),
      h('main', { id: 'main' }, content));
  }

  async function logout() {
    await api('POST', '/api/auth/logout', {}).catch(() => {});
    me = null;
    toast('Signed out.');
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

  // ---------- Sign in / sign up ----------
  const ERRORS = {
    github_off: 'GitHub sign-in is not enabled on this server.',
    github_state: 'The GitHub sign-in session expired. Please try again.',
    github_denied: 'GitHub refused the sign-in.',
    github_cancel: 'You cancelled the sign-in on GitHub.',
    github_secret: 'Server misconfigured: GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET is wrong (GitHub says incorrect_client_credentials).',
    github_redirect: 'Server misconfigured: the OAuth App callback URL must be exactly ' + location.origin + '/auth/github/callback (GitHub says redirect_uri_mismatch).',
    github_code: 'The GitHub sign-in code expired or was already used. Please try again.',
    github_network: 'The server could not reach github.com. Try again later.',
    github_profile: 'Signed in with GitHub but could not read your profile. Try again later.',
    github_email_exists: 'This GitHub email already has a Hostify account. Sign in with your password, then link GitHub under Account.',
    signup_off: 'Sign-ups are closed.',
    disabled: 'This account is suspended.',
    terms: 'You need to accept the Terms of Service and Privacy Policy to continue.',
  };
  const TERMS_ERR = { field: 'terms', message: 'Check this box to accept the Terms and Privacy Policy.' };
  function authView(mode, q) {
    const isSignup = mode === 'signup';
    const alert = h('div', { class: 'alert error form-alert', role: 'alert', hidden: !q.get('error') }, ERRORS[q.get('error')] || q.get('error') || '');
    const submit = h('button', { class: 'btn primary block lg', type: 'submit' }, isSignup ? 'Create account' : 'Sign in');
    const pw = h('input', { name: 'password', type: 'password', required: true, autocomplete: isSignup ? 'new-password' : 'current-password', minlength: isSignup ? 8 : null });
    const show = h('label', { class: 'check small' }, h('input', { type: 'checkbox', onchange: (e) => { pw.type = e.target.checked ? 'text' : 'password'; } }), 'Show password');
    const terms = h('input', { type: 'checkbox', name: 'terms', required: true, 'aria-required': 'true' });
    const ghBtn = h('button', { class: 'btn block lg', type: 'button', onclick: () => {
      if (!terms.checked) return fieldError(form, TERMS_ERR);
      location.href = '/auth/github?accept=1';
    } }, icon('github'), 'Continue with GitHub');
    const form = h('form', { novalidate: true },
      alert,
      isSignup ? h('div', { class: 'field' }, h('label', { for: 'name' }, 'Display name'), h('input', { id: 'name', name: 'name', type: 'text', autocomplete: 'name', maxlength: 60 })) : null,
      h('div', { class: 'field' }, h('label', { for: 'email' }, 'Email'), h('input', { id: 'email', name: 'email', type: 'email', required: true, autocomplete: 'email', inputmode: 'email', autofocus: true })),
      h('div', { class: 'field' }, h('label', { for: 'password' }, 'Password'), (pw.id = 'password', pw), isSignup ? h('p', { class: 'hint' }, 'At least 8 characters.') : null, show),
      h('div', { class: 'field terms-field' }, h('label', { class: 'check small' }, terms,
        h('span', null, 'I have read and accept the Hostify ', h('a', { href: '/terms', target: '_blank', rel: 'noopener' }, 'Terms of Service'), ' and ',
          h('a', { href: '/privacy', target: '_blank', rel: 'noopener' }, 'Privacy Policy'), '.'))),
      h('div', { style: 'margin-top:24px' }, submit),
      meta.github ? [h('div', { class: 'divider' }, 'or'), ghBtn] : null,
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
          h('a', { class: 'brand', href: '/', 'aria-label': 'Hostify home' }, logo()),
          h('h1', null, isSignup ? 'Create your Hostify account' : 'Sign in to Hostify'),
          h('p', { class: 'muted' }, isSignup ? 'Deploy static sites, React/Vite apps and serverless functions from GitHub.' : 'Welcome back.')),
        form,
        h('p', { class: 'muted small', style: 'text-align:center;margin-top:24px' },
          isSignup ? ['Already have an account? ', h('a', { href: '/login' }, 'Sign in')]
            : meta.signup ? ['No account yet? ', h('a', { href: '/signup' }, 'Sign up free')] : null),
      )));
  }
  route('/login', (p, q) => authView('login', q), { guest: true });
  route('/signup', (p, q) => authView('signup', q), { guest: true });

  // ---------- Project list ----------
  route('/dashboard', async () => {
    const data = await api('GET', '/api/projects');
    const list = data.projects;
    const canCreate = list.length < data.limit;
    const head = h('div', { class: 'page-head' },
      h('div', null, h('h1', null, 'Projects'), h('p', { class: 'muted' }, list.length + '/' + data.limit + ' projects · each project gets its own subdomain')),
      canCreate ? h('a', { class: 'btn primary', href: '/dashboard/new' }, icon('plus'), 'New project') : h('span', { class: 'muted small' }, 'Project limit reached'));
    let body;
    if (!list.length) {
      body = h('div', { class: 'card' }, h('div', { class: 'empty' },
        icon('rocket'),
        h('h2', null, 'No projects yet'),
        h('p', null, 'Connect a GitHub repo or drop a folder to get a live link.'),
        h('a', { class: 'btn primary', href: '/dashboard/new' }, icon('plus'), 'Create your first project')));
    } else {
      body = h('div', { class: 'grid' }, list.map((p) => h('a', { class: 'card project-card', href: '/dashboard/p/' + p.slug },
        h('div', { class: 'title' },
          h('div', { style: 'min-width:0' }, h('h3', { class: 'truncate', text: p.slug }), h('div', { class: 'muted small truncate', text: host(p.url) })),
          h('span', { class: 'spacer' }),
          p.disabled ? h('span', { class: 'badge error', text: 'Suspended' }) : p.latest ? stateBadge(p.latest.state) : h('span', { class: 'badge plain', text: 'Not deployed' })),
        p.repo ? h('div', { class: 'kv-line' }, icon('github'), h('span', { class: 'truncate', text: p.repo }), icon('branch'), h('span', { text: p.branch })) : h('div', { class: 'kv-line' }, icon('upload'), 'Deployed from uploads'),
        h('div', { class: 'kv-line' }, p.production ? [h('span', { class: 'truncate', text: p.production.message || (p.production.commit ? p.production.commit.slice(0, 7) : 'Upload') }), h('span', { class: 'spacer' }), h('span', { text: ago(p.production.readyAt) })] : 'No production deployment'),
      )));
    }
    const view = shell(h('div', { class: 'page' }, head, body), 'projects');
    if (list.some((p) => p.latest && (p.latest.state === 'queued' || p.latest.state === 'building'))) {
      pollTimer = setInterval(() => { if (location.pathname === '/dashboard') refresh(); }, 4000);
    }
    return view;
  }, { auth: true });

  // ---------- New project ----------
  route('/dashboard/new', async (p, q) => {
    const info = await api('GET', '/api/auth/me');
    const domainList = info.domains && info.domains.length ? info.domains : [info.domain];
    const repos = me.github ? await api('GET', '/api/github/repos').catch(() => ({ repos: [] })) : { repos: [] };
    let mode = q.get('mode') === 'upload' ? 'upload' : 'github';
    let pendingUpload = null;

    const slug = h('input', { id: 'slug', name: 'slug', type: 'text', required: true, autocomplete: 'off', spellcheck: 'false', maxlength: 40, placeholder: 'my-project', pattern: '[a-z0-9-]{3,40}' });
    const urlPreview = h('p', { class: 'hint' });
    const domainSel = h('select', { id: 'domain', name: 'domain', 'aria-label': 'Domain' }, domainList.map((d) => h('option', { value: d, text: '.' + d })));
    const updateUrl = () => { urlPreview.textContent = 'URL: https://' + (slug.value || 'my-project') + '.' + domainSel.value; };
    domainSel.addEventListener('change', updateUrl);
    slug.addEventListener('input', () => { slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, ''); updateUrl(); });

    const repo = h('input', { id: 'repo', name: 'repo', type: 'text', placeholder: 'owner/repo or a GitHub link (folder links work too)', autocomplete: 'off', spellcheck: 'false', list: repos.repos.length ? 'repo-list' : null });
    const branch = h('input', { id: 'branch', name: 'branch', type: 'text', value: 'main', autocomplete: 'off', spellcheck: 'false' });
    const rootDir = h('input', { id: 'rootDir', name: 'rootDir', type: 'text', placeholder: '(empty = repo root)', autocomplete: 'off', spellcheck: 'false' });
    repo.addEventListener('change', () => {
      // Pasting .../tree/<branch>/<folder> fills in the branch and root directory.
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
        h('p', { class: 'hint' }, me.github ? 'Start typing to pick one of your repos (private ones too).' : ['Public repos only. For private repos and automatic webhooks, ', h('a', { href: '/dashboard/account' }, 'link GitHub'), '.'])),
      h('div', { class: 'row', style: 'align-items:start;margin-top:16px' },
        h('div', { class: 'field', style: 'flex:1;min-width:160px' }, h('label', { for: 'branch' }, 'Production branch'), branch),
        h('div', { class: 'field', style: 'flex:1;min-width:160px;margin-top:0' }, h('label', { for: 'rootDir' }, 'Root directory'), rootDir)));

    const upPanel = uploadZone((files) => { pendingUpload = files; });

    const segGh = h('button', { type: 'button', role: 'tab', 'aria-selected': 'true' }, icon('github'), 'From GitHub');
    const segUp = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false' }, icon('upload'), 'Upload');
    const setMode = (m) => { mode = m; segGh.setAttribute('aria-selected', String(m === 'github')); segUp.setAttribute('aria-selected', String(m === 'upload')); ghPanel.hidden = m !== 'github'; upPanel.hidden = m !== 'upload'; };
    segGh.addEventListener('click', () => setMode('github'));
    segUp.addEventListener('click', () => setMode('upload'));

    const submit = h('button', { class: 'btn primary', type: 'submit' }, icon('rocket'), 'Create & deploy');
    const form = h('form', { novalidate: true, class: 'card' },
      h('div', { class: 'card-body' },
        h('div', { class: 'field' }, h('label', { for: 'slug' }, 'Project name (subdomain)'),
          domainList.length > 1 ? h('div', { class: 'input-group' }, slug, domainSel) : slug, urlPreview),
        h('div', { class: 'field' }, h('span', { class: 'label' }, 'Source'), h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Source' }, segGh, segUp)),
        h('div', { style: 'margin-top:16px' }, ghPanel, upPanel),
        h('div', { class: 'alert error form-alert', role: 'alert', hidden: true, style: 'margin-top:16px' })),
      h('div', { class: 'card-foot' }, h('p', { class: 'muted small' }, 'Static files are served as-is; files in ', h('code', null, 'api/'), ' become serverless functions.'), h('div', { class: 'row' }, h('a', { class: 'btn', href: '/dashboard' }, 'Cancel'), submit)));
    updateUrl();
    setMode(mode);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (mode === 'upload' && !pendingUpload) return fieldError(form, { message: 'Choose a folder or a .zip file to upload.' });
      if (mode === 'github' && !repo.value.trim()) return fieldError(form, { field: 'repo', message: 'Enter a GitHub repo, or switch to "Upload".' });
      busy(submit, true);
      try {
        const r = await api('POST', '/api/projects', { slug: slug.value, domain: domainSel.value, repo: mode === 'github' ? repo.value : '', branch: branch.value, rootDir: rootDir.value });
        if (mode === 'upload') await uploadDeploy(r.project.slug, pendingUpload);
        toast('Created ' + r.project.slug + '.');
        go('/dashboard/p/' + r.project.slug, true);
      } catch (err) { fieldError(form, err); }
      finally { busy(submit, false); }
    });
    return shell(h('div', { class: 'page', style: 'max-width:720px' },
      h('div', { class: 'crumbs' }, h('a', { href: '/dashboard' }, 'Projects'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', null, 'New')),
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'New project'), h('p', { class: 'muted' }, 'Static sites work as-is. React, Vite, Vue, Svelte, Astro… with a package.json are installed and built automatically. Files in api/ run as serverless functions.'))),
      form), 'projects');
  }, { auth: true });

  // ---------- Upload: folder → tar.gz right in the browser ----------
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
      h('p', null, h('strong', null, 'Drop your site folder here')),
      h('p', { class: 'small' }, 'or'),
      h('div', { class: 'row', style: 'justify-content:center' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => dirInput.click() }, icon('folder'), 'Choose folder'),
        h('button', { class: 'btn sm', type: 'button', onclick: () => zipInput.click() }, 'Choose .zip file')),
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
      status.textContent = 'Reading folder…';
      const files = [];
      for (const en of entries) await walk(en, '', files);
      if (!files.length) { status.textContent = 'No files could be read.'; return; }
      pick({ files }, describe(files));
    });
    return zone;
  }
  function describe(files) {
    const kept = files.filter((f) => !skipPath(f.path));
    const total = kept.reduce((s, f) => s + f.file.size, 0);
    return kept.length + ' files · ' + bytes(total) + (kept.length < files.length ? ' (node_modules/.git skipped)' : '');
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

  // Write a tar (ustar + pax for long names), then gzip it with CompressionStream.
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
      // When the folder "site/" is chosen, strip the "site/" prefix.
      const first = files[0].path.split('/')[0];
      if (files.every((f) => f.path.startsWith(first + '/'))) files = files.map((f) => ({ path: f.path.slice(first.length + 1), file: f.file }));
      body = await makeTarGz(files);
    }
    return api('POST', '/api/projects/' + slug + '/upload', body);
  }

  // ---------- Project page ----------
  const TABS = [['', 'Overview'], ['deployments', 'Deployments'], ['logs', 'Function logs'], ['env', 'Environment'], ['kv', 'KV'], ['settings', 'Settings']];
  function projectShell(p, tab, content) {
    return shell(h('div', { class: 'page' },
      h('div', { class: 'crumbs' }, h('a', { href: '/dashboard' }, 'Projects'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', { text: p.slug })),
      h('div', { class: 'page-head' },
        h('div', { style: 'min-width:0' }, h('h1', { class: 'truncate', text: p.slug }), h('p', null, h('a', { href: p.url, target: '_blank', rel: 'noopener' }, host(p.url), ' ', icon('external')))),
        h('div', { class: 'row' },
          p.repo ? h('a', { class: 'btn', href: 'https://github.com/' + p.repo, target: '_blank', rel: 'noopener' }, icon('github'), h('span', { class: 'hide-sm' }, 'Repo')) : null,
          h('a', { class: 'btn primary', href: p.url, target: '_blank', rel: 'noopener' }, 'Visit', icon('external')))),
      p.disabled ? h('div', { class: 'alert error', role: 'alert', style: 'margin-bottom:24px' }, 'This project was suspended by an admin' + (p.disabledReason ? ': ' + p.disabledReason : '.')) : null,
      h('nav', { class: 'tabs', 'aria-label': 'Project sections' }, TABS.map(([k, label]) => h('a', { href: '/dashboard/p/' + p.slug + (k ? '/' + k : ''), 'aria-current': tab === k ? 'page' : null }, label))),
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
          d.source === 'github' ? [d.message || (d.commit ? d.commit.slice(0, 7) : d.ref), d.ref && !/^[0-9a-f]{40}$/.test(d.ref) ? ' · ' + d.ref : ''] : 'Manual upload',
          d.functions.length ? ' · ' + d.functions.length + ' function' : '')),
      h('span', { class: 'muted small', title: fullTime(d.createdAt), text: ago(d.createdAt) + (d.createdBy ? ' · ' + d.createdBy : '') }));
  }

  async function deployActions(p, onDone) {
    const up = h('div', { hidden: true, style: 'margin-top:16px' });
    let picked = null;
    const zone = uploadZone((f) => { picked = f; upBtn.disabled = false; });
    const upBtn = h('button', { class: 'btn primary sm', type: 'button', disabled: true }, 'Deploy upload');
    upBtn.addEventListener('click', async () => {
      busy(upBtn, true);
      try { const r = await uploadDeploy(p.slug, picked); toast('Files received, deploying…'); onDone(r.deployment); }
      catch (e) { toast(e.message, 'error'); }
      finally { busy(upBtn, false); }
    });
    append(up, [zone, h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:12px' }, upBtn)]);
    const ghBtn = p.repo ? h('button', { class: 'btn primary', type: 'button' }, icon('refresh'), 'Redeploy ' + p.branch) : null;
    if (ghBtn) ghBtn.addEventListener('click', async () => {
      busy(ghBtn, true);
      try { const r = await api('POST', '/api/projects/' + p.slug + '/deployments', {}); toast('Deployment queued.'); onDone(r.deployment); }
      catch (e) { toast(e.message, 'error'); }
      finally { busy(ghBtn, false); }
    });
    const toggle = h('button', { class: 'btn', type: 'button', 'aria-expanded': 'false' }, icon('upload'), 'Upload folder / zip');
    toggle.addEventListener('click', () => { up.hidden = !up.hidden; toggle.setAttribute('aria-expanded', String(!up.hidden)); });
    return h('div', null, h('div', { class: 'row' }, ghBtn, toggle), up);
  }

  route('/dashboard/p/:slug', async ({ slug }) => {
    const [{ project: p, domain }, deps] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/deployments')]);
    const prod = deps.deployments.find((d) => d.id === deps.productionId);
    const latest = deps.deployments[0];
    const goDep = (d) => go('/dashboard/p/' + p.slug + '/d/' + d.id);
    const prodCard = h('section', { class: 'card', 'aria-labelledby': 'prod-h' },
      h('div', { class: 'card-head' }, h('h2', { id: 'prod-h' }, 'Production'), prod ? h('span', { class: 'badge ready', text: 'Live' }) : h('span', { class: 'badge plain', text: 'None' })),
      h('div', { class: 'card-body' }, prod ? h('dl', { class: 'meta-grid', style: 'margin:0' },
        h('div', null, h('dt', null, 'Domain'), h('dd', null, h('a', { href: p.url, target: '_blank', rel: 'noopener', text: host(p.url) }))),
        h('div', null, h('dt', null, 'Source'), h('dd', { text: prod.source === 'github' ? (prod.message || prod.commit.slice(0, 7) || prod.ref) : 'Manual upload' })),
        h('div', null, h('dt', null, 'Updated'), h('dd', { title: fullTime(prod.readyAt), text: ago(prod.readyAt) })),
        h('div', null, h('dt', null, 'Size'), h('dd', { text: prod.files + ' files · ' + bytes(prod.bytes) })),
        h('div', null, h('dt', null, 'Serverless function'), h('dd', null, prod.functions.length ? prod.functions.map((f) => h('div', null, h('code', { text: f.route }))) : 'None')),
      ) : h('p', { class: 'muted' }, latest && latest.state === 'error' ? 'The latest deployment failed. Check its log for details.' : 'Nothing is live yet. Deploy to get a link.')),
      h('div', { class: 'card-foot' }, h('span', { class: 'muted small' }, p.repo ? ['Deploys automatically on push to ', h('code', { text: p.branch })] : 'Deployed from manual uploads'), null));
    const actions = await deployActions(p, goDep);
    const recent = h('section', { class: 'card', 'aria-labelledby': 'recent-h' },
      h('div', { class: 'card-head' }, h('h2', { id: 'recent-h' }, 'Recent deployments'), h('a', { class: 'btn sm ghost', href: '/dashboard/p/' + p.slug + '/deployments' }, 'View all')),
      deps.deployments.length ? h('ul', { class: 'list' }, deps.deployments.slice(0, 5).map((d) => deployRow(p, d, deps.productionId))) : h('div', { class: 'empty' }, 'No deployments yet.'));
    const help = h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Serverless function')),
      h('div', { class: 'card-body stack', style: 'gap:12px' },
        h('p', { class: 'small muted' }, 'Each file in ', h('code', null, 'api/'), ' is an endpoint. For example ', h('code', null, 'api/hello.js'), ' → ', h('code', null, '/api/hello'), '.'),
        h('pre', { class: 'log', style: 'border-radius:8px' }, "import { kv } from 'hostify';\n\nexport default async (req) => {\n  const n = await kv.incr('views');\n  return Response.json({ views: n });\n};"),
        h('p', { class: 'small muted' }, 'Limits: ' + lim('fnTimeout', 30) + ' s per invocation (set maxDuration in hostify.json, up to ' + lim('fnMaxTimeout', 120) + ' s), ' + lim('fnMemoryMb', 256) + ' MB memory.'),
        h('a', { class: 'small', href: '/docs' }, 'Read the docs')));
    const view = projectShell(p, '', h('div', { class: 'two-col' }, h('div', { class: 'stack' }, prodCard, h('section', { class: 'card' }, h('div', { class: 'card-body' }, actions)), recent), h('div', { class: 'stack' }, help)));
    if (deps.deployments.some((d) => d.state === 'queued' || d.state === 'building')) pollTimer = setInterval(refresh, 3000);
    return view;
  }, { auth: true });

  route('/dashboard/p/:slug/deployments', async ({ slug }) => {
    const [{ project: p }, deps] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/deployments')]);
    const view = projectShell(p, 'deployments', h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'All deployments'), h('span', { class: 'muted small' }, 'Recent deployments are kept')),
      deps.deployments.length ? h('ul', { class: 'list' }, deps.deployments.map((d) => deployRow(p, d, deps.productionId))) : h('div', { class: 'empty' }, 'No deployments yet.')));
    if (deps.deployments.some((d) => d.state === 'queued' || d.state === 'building')) pollTimer = setInterval(refresh, 3000);
    return view;
  }, { auth: true });

  route('/dashboard/p/:slug/d/:id', async ({ slug, id }) => {
    const [{ project: p }, r] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/deployments/' + id)]);
    const d = r.deployment;
    const promote = d.state === 'ready' && !r.isProduction ? h('button', { class: 'btn primary', type: 'button' }, icon('rocket'), 'Promote to production') : null;
    if (promote) promote.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Promote this deployment?', text: 'The main project URL will serve ' + d.id.slice(0, 8) + ' right away. You can switch back at any time.', ok: 'Promote' }))) return;
      busy(promote, true);
      try { await api('POST', '/api/projects/' + slug + '/deployments/' + id + '/promote', {}); toast('Promoted to production.'); render(); }
      catch (e) { toast(e.message, 'error'); busy(promote, false); }
    });
    const del = !r.isProduction && d.state !== 'queued' && d.state !== 'building' ? h('button', { class: 'btn danger', type: 'button' }, icon('trash'), 'Delete') : null;
    if (del) del.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Delete this deployment?', text: 'The files of ' + d.id.slice(0, 8) + ' will be deleted permanently and its preview link will stop working.', ok: 'Delete', danger: true }))) return;
      try { await api('DELETE', '/api/projects/' + slug + '/deployments/' + id); toast('Deleted.'); go('/dashboard/p/' + slug + '/deployments', true); }
      catch (e) { toast(e.message, 'error'); }
    });
    const logBox = h('pre', { class: 'log', tabindex: '0', 'aria-label': 'Build log', text: d.log || '(empty)' });
    const view = projectShell(p, 'deployments', h('div', { class: 'stack' },
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('div', { class: 'row' }, h('h2', { class: 'mono', text: d.id.slice(0, 8) }), stateBadge(d.state), r.isProduction ? h('span', { class: 'badge prod', text: 'Production' }) : null),
          h('div', { class: 'row' }, del, promote)),
        h('div', { class: 'card-body' }, h('dl', { class: 'meta-grid', style: 'margin:0' },
          h('div', null, h('dt', null, 'Deployment URL'), h('dd', null, d.state === 'ready' ? h('a', { href: d.url, target: '_blank', rel: 'noopener', text: host(d.url) }) : '—')),
          h('div', null, h('dt', null, 'Source'), h('dd', null, d.source === 'github' ? [p.repo + ' @ ', h('code', { text: d.commit ? d.commit.slice(0, 7) : d.ref })] : 'Manual upload')),
          d.message ? h('div', null, h('dt', null, 'Commit'), h('dd', { text: d.message })) : null,
          h('div', null, h('dt', null, 'Created'), h('dd', { text: fullTime(d.createdAt) })),
          d.state === 'ready' ? h('div', null, h('dt', null, 'Output'), h('dd', { text: d.files + ' files · ' + bytes(d.bytes) })) : null,
          d.functions.length ? h('div', null, h('dt', null, 'Function'), h('dd', null, d.functions.map((f) => h('div', null, h('code', { text: f.route }))))) : null))),
      h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Build log')), logBox)));
    if (d.state === 'queued' || d.state === 'building') {
      // Follow the log in place (no full re-render): only stick to the bottom if the reader is already there.
      requestAnimationFrame(() => { logBox.scrollTop = logBox.scrollHeight; });
      pollTimer = setInterval(async () => {
        const n = await api('GET', '/api/projects/' + slug + '/deployments/' + id).catch(() => null);
        if (!n || location.pathname !== '/dashboard/p/' + slug + '/d/' + id) return;
        if (n.deployment.state !== d.state) return refresh();
        const text = n.deployment.log || '(empty)';
        if (text === logBox.textContent) return;
        const atBottom = logBox.scrollHeight - logBox.scrollTop - logBox.clientHeight < 24;
        logBox.textContent = text;
        if (atBottom) logBox.scrollTop = logBox.scrollHeight;
      }, 2000);
    }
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
      const details = l.output ? h('details', { style: 'width:100%' }, h('summary', { class: 'small muted', style: 'cursor:pointer' }, 'Output (' + l.output.split('\n').length + ' lines)'), h('pre', { class: 'log', style: 'border-radius:8px;margin-top:8px', text: l.output })) : null;
      return h('li', null,
        h('span', { class: 'badge ' + (ok ? 'ready' : 'error'), text: String(l.status) }),
        h('code', { text: l.method }),
        h('span', { class: 'grow truncate mono small', text: l.path }),
        h('span', { class: 'muted small', text: l.durationMs + ' ms' }),
        h('span', { class: 'muted small', title: fullTime(l.ts), text: new Date(l.ts).toLocaleTimeString('en-US') }),
        details);
    };
    if (r.logs.length) r.logs.forEach((l) => list.appendChild(row(l)));
    const empty = h('div', { class: 'empty', hidden: r.logs.length > 0 }, icon('log'), 'No function invocations yet.');
    const clear = h('button', { class: 'btn sm danger', type: 'button' }, 'Clear logs');
    clear.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Clear all logs?', text: 'This cannot be undone.', ok: 'Clear', danger: true }))) return;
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
      h('div', { class: 'card-head' }, h('h2', null, 'Recent invocations'), h('div', { class: 'row' }, h('label', { class: 'check small' }, live, 'Live'), clear)),
      list, empty));
  }, { auth: true });

  // ---------- Environment variables ----------
  route('/dashboard/p/:slug/env', async ({ slug }) => {
    const [{ project: p }, r] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/env')]);
    const key = h('input', { name: 'key', type: 'text', placeholder: 'API_KEY', autocomplete: 'off', spellcheck: 'false', required: true });
    const value = h('input', { name: 'value', type: 'password', placeholder: 'value', autocomplete: 'off', spellcheck: 'false' });
    const add = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
    const form = h('form', { class: 'card-body', novalidate: true },
      h('div', { class: 'row', style: 'align-items:end' },
        h('div', { class: 'field', style: 'flex:1;min-width:160px' }, h('label', null, 'Name'), key),
        h('div', { class: 'field', style: 'flex:2;min-width:200px;margin-top:0' }, h('label', null, 'Value'), value),
        add),
      h('p', { class: 'hint', style: 'margin-top:8px' }, 'Read it in functions with ', h('code', null, 'process.env.NAME'), '. Takes effect on the next invocation, no redeploy needed. Values are encrypted at rest.'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      busy(add, true);
      try { await api('PUT', '/api/projects/' + slug + '/env', { key: key.value.trim(), value: value.value }); toast('Saved ' + key.value.trim() + '.'); render(); }
      catch (err) { fieldError(form, err); busy(add, false); }
    });
    const list = r.env.length ? h('ul', { class: 'list' }, r.env.map((v) => {
      const val = h('code', { class: 'truncate', style: 'max-width:100%', text: '••••••••' });
      let shown = false;
      const reveal = h('button', { class: 'btn sm ghost', type: 'button', 'aria-pressed': 'false' }, 'Show');
      reveal.addEventListener('click', () => { shown = !shown; val.textContent = shown ? v.value : '••••••••'; reveal.textContent = shown ? 'Hide' : 'Show'; reveal.setAttribute('aria-pressed', String(shown)); });
      const del = h('button', { class: 'btn sm danger', type: 'button', 'aria-label': 'Delete ' + v.key }, icon('trash'));
      del.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Delete ' + v.key + '?', ok: 'Delete', danger: true }))) return;
        await api('DELETE', '/api/projects/' + slug + '/env/' + encodeURIComponent(v.key)); toast('Deleted.'); render();
      });
      return h('li', null, h('code', { style: 'font-weight:600', text: v.key }), h('div', { class: 'grow', style: 'display:flex' }, val), h('span', { class: 'muted small hide-sm', text: ago(v.updatedAt) }), reveal, del);
    })) : h('div', { class: 'empty' }, icon('key'), 'No variables yet.');
    return projectShell(p, 'env', h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Environment variables')), form, h('div', { style: 'border-top:1px solid var(--border)' }, list)));
  }, { auth: true });

  // ---------- KV ----------
  route('/dashboard/p/:slug/kv', async ({ slug }, q) => {
    const prefix = q.get('prefix') || '';
    const [{ project: p }, r] = await Promise.all([api('GET', '/api/projects/' + slug), api('GET', '/api/projects/' + slug + '/kv?prefix=' + encodeURIComponent(prefix))]);
    const search = h('input', { type: 'search', placeholder: 'Filter by key prefix…', value: prefix, 'aria-label': 'Filter by prefix' });
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter') go('/dashboard/p/' + slug + '/kv' + (search.value ? '?prefix=' + encodeURIComponent(search.value) : ''), true); });
    const editor = h('section', { class: 'card', hidden: true });
    const openEditor = async (k) => {
      let val = '';
      if (k) { try { val = (await api('GET', '/api/projects/' + slug + '/kv/item?key=' + encodeURIComponent(k))).value; } catch (e) { return toast(e.message, 'error'); } }
      try { val = JSON.stringify(JSON.parse(val), null, 2); } catch (e) { /* keep as is */ }
      const kIn = h('input', { name: 'key', type: 'text', value: k || '', readonly: Boolean(k), spellcheck: 'false' });
      const vIn = h('textarea', { name: 'value', spellcheck: 'false' });
      vIn.value = val || '""';
      const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
      const f = h('form', { novalidate: true },
        h('div', { class: 'card-head' }, h('h2', null, k ? 'Edit key' : 'Add key'), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { editor.hidden = true; } }, 'Close')),
        h('div', { class: 'card-body' }, h('div', { class: 'field' }, h('label', null, 'Key'), kIn), h('div', { class: 'field' }, h('label', null, 'Value (JSON)'), vIn)),
        h('div', { class: 'card-foot' }, h('span', { class: 'hint' }, 'Strings must be wrapped in double quotes.'), save));
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); busy(save, true);
        try { await api('PUT', '/api/projects/' + slug + '/kv/item', { key: kIn.value, value: vIn.value }); toast('Saved.'); render(); }
        catch (err) { fieldError(f, err); busy(save, false); }
      });
      editor.replaceChildren(f); editor.hidden = false; (k ? vIn : kIn).focus();
    };
    const pct = Math.min(100, Math.round((r.usage.bytes / r.usage.quota) * 100));
    const list = r.keys.length ? h('ul', { class: 'list' }, r.keys.map((k) => {
      const del = h('button', { class: 'btn sm danger', type: 'button', 'aria-label': 'Delete ' + k.key }, icon('trash'));
      del.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Delete this key?', text: k.key, ok: 'Delete', danger: true }))) return;
        await api('DELETE', '/api/projects/' + slug + '/kv/item?key=' + encodeURIComponent(k.key)); render();
      });
      return h('li', null,
        h('button', { class: 'btn sm ghost grow', type: 'button', style: 'justify-content:flex-start;min-width:0', onclick: () => openEditor(k.key) }, h('code', { class: 'truncate', text: k.key })),
        h('span', { class: 'muted small', text: bytes(k.size) }),
        h('span', { class: 'muted small hide-sm', text: k.expiresAt ? 'expires ' + new Date(k.expiresAt).toLocaleString('en-US') : ago(k.updatedAt) }),
        del);
    })) : h('div', { class: 'empty' }, icon('database'), prefix ? 'No matching keys.' : 'The KV store is empty. Functions write to it with kv.set().');
    return projectShell(p, 'kv', h('div', { class: 'stack' }, editor, h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('div', null, h('h2', null, 'KV store'), h('p', { class: 'muted small', text: r.usage.keys + ' key · ' + bytes(r.usage.bytes) + ' / ' + bytes(r.usage.quota) + ' (' + pct + '%)' })),
        h('button', { class: 'btn sm', type: 'button', onclick: () => openEditor(null) }, icon('plus'), 'Add key')),
      h('div', { class: 'card-body', style: 'padding-bottom:12px' }, search),
      list,
      r.cursor ? h('div', { class: 'card-foot' }, h('span', { class: 'muted small' }, 'More keys exist. Filter by prefix to narrow down.')) : null)));
  }, { auth: true });

  // ---------- Project settings ----------
  route('/dashboard/p/:slug/settings', async ({ slug }) => {
    const r = await api('GET', '/api/projects/' + slug);
    const p = r.project;

    // ---- Domain: subdomain + base domain ----
    const subInput = h('input', { name: 'slug', type: 'text', value: p.slug, required: true, maxlength: 40, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Subdomain' });
    const domainList = r.domains && r.domains.length ? r.domains : [r.domain];
    const domSel = h('select', { name: 'domain', 'aria-label': 'Base domain' }, domainList.map((d) => h('option', { value: d, text: '.' + d, selected: d === p.domain })));
    const domPreview = h('p', { class: 'hint' });
    const updDom = () => { domPreview.textContent = 'New URL: https://' + (subInput.value || p.slug) + '.' + domSel.value; };
    subInput.addEventListener('input', () => { subInput.value = subInput.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, ''); updDom(); });
    domSel.addEventListener('change', updDom);
    updDom();
    const saveDom = h('button', { class: 'btn primary', type: 'submit' }, 'Change domain');
    const domForm = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Domain')),
      h('div', { class: 'card-body' },
        h('div', { class: 'field' }, h('label', null, 'Subdomain'), h('div', { class: 'input-group' }, subInput, domainList.length > 1 ? domSel : h('span', { class: 'addon', text: '.' + domainList[0] })), domPreview,
          h('p', { class: 'hint' }, 'Changing the subdomain retires the old URL. Changing the base domain redirects the old URL to the new one.'))),
      h('div', { class: 'card-foot' }, h('span'), saveDom));
    domForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (subInput.value === p.slug && domSel.value === p.domain) return toast('Nothing changed.');
      const ok = await confirmDialog({ title: 'Change domain?', text: 'New URL: ' + domPreview.textContent.replace('New URL: ', '') + '. The current URL ' + host(p.url) + (subInput.value !== p.slug ? ' will stop working.' : ' will redirect to the new one.'), ok: 'Change domain' });
      if (!ok) return;
      busy(saveDom, true);
      try {
        const res = await api('PATCH', '/api/projects/' + slug, { slug: subInput.value, domain: domSel.value });
        toast('Domain changed.');
        go('/dashboard/p/' + res.project.slug + '/settings', true);
      } catch (err) { fieldError(domForm, err); }
      finally { busy(saveDom, false); }
    });

    // ---- Custom domains ----
    const customBox = h('div', { class: 'stack', style: 'gap:12px' });
    const drawCustom = (list) => {
      customBox.replaceChildren(...(list.length ? list.map((c) => {
        const verify = h('button', { class: 'btn sm', type: 'button' }, 'Verify');
        const del = h('button', { class: 'btn sm ghost', type: 'button' }, 'Remove');
        verify.addEventListener('click', async () => {
          busy(verify, true);
          try { const res = await api('POST', '/api/projects/' + slug + '/domains/' + encodeURIComponent(c.host) + '/verify', {}); toast('Verified ' + c.host + '.'); drawCustom(res.customDomains); }
          catch (err) { toast(err.message, 'error'); } finally { busy(verify, false); }
        });
        del.addEventListener('click', async () => {
          if (!(await confirmDialog({ title: 'Remove ' + c.host + '?', text: 'This domain will stop pointing to the project.', ok: 'Remove', danger: true }))) return;
          const res = await api('DELETE', '/api/projects/' + slug + '/domains/' + encodeURIComponent(c.host)); drawCustom(res.customDomains);
        });
        return h('div', { class: 'custom-domain' },
          h('div', { class: 'row' }, h('b', { class: 'mono grow truncate', text: c.host }), c.verified ? h('span', { class: 'badge ready', text: 'Active' }) : h('span', { class: 'badge plain', text: 'Pending' }), c.verified ? null : verify, del),
          c.verified ? null : h('div', { class: 'dns-steps small' },
            h('p', { class: 'muted' }, '1. Add this TXT record to prove you own the domain:'),
            h('div', { class: 'dns-row' }, h('span', { class: 'muted', text: 'TXT' }), h('code', { text: c.txtName }), h('code', { text: c.txtValue }), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => copy(c.txtValue) }, icon('copy'), h('span', { class: 'sr-only' }, 'Copy'))),
            h('p', { class: 'muted' }, '2. Point the domain to Hostify (Cloudflare proxy on):'),
            h('div', { class: 'dns-row' }, h('span', { class: 'muted', text: 'CNAME' }), h('code', { text: c.host }), h('code', { text: host(p.url) })),
            h('p', { class: 'muted' }, 'Then click Verify. A CNAME to a domain on another Cloudflare account may be blocked; if so, ask the admin how to point it at the server directly.')));
      }) : [h('p', { class: 'muted small' }, 'No custom domains yet.')]));
    };
    drawCustom(p.customDomains || []);
    const newHost = h('input', { type: 'text', placeholder: 'www.example.com', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Custom domain' });
    const addHost = h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Add');
    const customForm = h('form', { class: 'row', novalidate: true, style: 'flex-wrap:nowrap' }, newHost, addHost);
    customForm.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(addHost, true);
      try { const res = await api('POST', '/api/projects/' + slug + '/domains', { host: newHost.value }); newHost.value = ''; drawCustom(res.customDomains); }
      catch (err) { toast(err.message, 'error'); } finally { busy(addHost, false); }
    });
    const custom = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Custom domains')),
      h('div', { class: 'card-body stack', style: 'gap:16px' }, h('p', { class: 'muted small' }, 'Attach a domain you own (e.g. www.example.com) to this project.'), customForm, customBox));

    // ---- Build ----
    const buildCard = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Build'), r.canBuild ? h('span', { class: 'badge ready', text: 'Enabled' }) : h('span', { class: 'badge plain', text: 'Disabled' })),
      h('div', { class: 'card-body stack', style: 'gap:8px' },
        h('p', { class: 'small muted' }, 'Repos with a package.json build script (React, Vite, Vue, Svelte, Astro, Next export, Angular…) are installed and built automatically in an isolated sandbox, up to ' + lim('buildMinutes', 15) + ' minutes. Project environment variables (e.g. VITE_API_URL) are available during the build.'),
        r.canBuild ? null : h('p', { class: 'small' }, 'Server-side builds are not enabled for your account. Ask an admin, or build with GitHub Actions.'),
        h('a', { class: 'small', href: '/docs#d-build' }, 'Build configuration')));
    const repo = h('input', { name: 'repo', type: 'text', value: p.repo, placeholder: 'owner/repo', spellcheck: 'false' });
    const branch = h('input', { name: 'branch', type: 'text', value: p.branch, spellcheck: 'false' });
    const rootDir = h('input', { name: 'rootDir', type: 'text', value: p.rootDir, placeholder: '(repo root)', spellcheck: 'false' });
    const auto = h('input', { type: 'checkbox', checked: p.autoDeploy });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save changes');
    const git = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Git')),
      h('div', { class: 'card-body' },
        h('div', { class: 'field' }, h('label', null, 'Repo GitHub'), repo, h('p', { class: 'hint' }, 'Leave empty to deploy from uploads only.')),
        h('div', { class: 'row', style: 'align-items:start;margin-top:16px' },
          h('div', { class: 'field', style: 'flex:1;min-width:160px' }, h('label', null, 'Production branch'), branch),
          h('div', { class: 'field', style: 'flex:1;min-width:160px;margin-top:0' }, h('label', null, 'Root directory'), rootDir)),
        h('label', { class: 'check', style: 'margin-top:16px' }, auto, h('span', null, 'Deploy on push', h('br'), h('span', { class: 'hint' }, 'Pushes to the production branch update the main URL. Other branches get preview deployments.')))),
      h('div', { class: 'card-foot' }, h('span'), save));
    git.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(save, true);
      try {
        const res = await api('PATCH', '/api/projects/' + slug, { repo: repo.value, branch: branch.value, rootDir: rootDir.value, autoDeploy: auto.checked });
        toast(res.webhook && res.webhook.auto ? 'Saved and GitHub webhook installed.' : 'Saved.');
      } catch (err) { fieldError(git, err); }
      finally { busy(save, false); }
    });

    const secretRow = (label, value, what, hint) => {
      const code = h('code', { class: 'truncate', style: 'flex:1;min-width:0;display:block;padding:8px', text: value });
      const rotate = h('button', { class: 'btn sm', type: 'button' }, 'Regenerate');
      rotate.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Regenerate ' + label.toLowerCase() + '?', text: 'The old value stops working immediately.', ok: 'Regenerate' }))) return;
        await api('POST', '/api/projects/' + slug + '/rotate-secrets', { what }); toast('Regenerated.'); render();
      });
      return h('div', { class: 'field' }, h('label', null, label), h('div', { class: 'row', style: 'flex-wrap:nowrap' }, code, h('button', { class: 'btn sm', type: 'button', onclick: () => copy(value) }, icon('copy'), h('span', { class: 'sr-only' }, 'Copy')), what ? rotate : null), hint ? h('p', { class: 'hint' }, hint) : null);
    };
    const autoHook = me.github && p.repo ? h('button', { class: 'btn sm', type: 'button' }, icon('github'), 'Install webhook on repo') : null;
    if (autoHook) autoHook.addEventListener('click', async () => {
      busy(autoHook, true);
      try { await api('POST', '/api/projects/' + slug + '/webhook', {}); toast('Webhook installed.'); } catch (e) { toast(e.message, 'error'); }
      finally { busy(autoHook, false); }
    });
    const hooks = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Webhook & deploy hook'), autoHook),
      h('div', { class: 'card-body' },
        h('p', { class: 'muted small', style: 'margin-bottom:16px' }, 'To deploy on push without linking GitHub: open the repo → Settings → Webhooks → Add webhook, paste the Payload URL and Secret below, set Content type to application/json and choose "Just the push event".'),
        secretRow('Payload URL', r.webhookUrl),
        h('div', { style: 'margin-top:16px' }, secretRow('Secret', p.webhookSecret, 'webhookSecret')),
        h('div', { style: 'margin-top:16px' }, secretRow('Deploy hook', r.deployHookUrl, 'deployHook', 'Send a POST to this URL (e.g. from cron or CI) to redeploy the production branch.'))));

    const danger = h('section', { class: 'card danger-zone' },
      h('div', { class: 'card-head' }, h('h2', null, 'Delete project')),
      h('div', { class: 'card-body' }, h('p', { class: 'muted' }, 'Permanently deletes the project with all deployments, environment variables, KV data and logs. ' + host(p.url) + ' will stop working.')),
      h('div', { class: 'card-foot' }, h('span'), h('button', {
        class: 'btn danger solid', type: 'button',
        onclick: async () => {
          const ok = await confirmDialog({ title: 'Delete ' + p.slug + '?', text: 'This cannot be undone.', typeToConfirm: p.slug, ok: 'Delete forever', danger: true });
          if (!ok) return;
          try { await api('DELETE', '/api/projects/' + slug, { confirm: ok }); toast('Project deleted.'); go('/dashboard', true); } catch (e) { toast(e.message, 'error'); }
        },
      }, 'Delete project…')));
    return projectShell(p, 'settings', h('div', { class: 'stack', style: 'max-width:760px' }, domForm, custom, git, buildCard, hooks, danger));
  }, { auth: true });

  // ---------- Account ----------
  route('/dashboard/account', async (p, q) => {
    const sessions = (await api('GET', '/api/auth/sessions')).sessions;
    const msg = q.get('linked') === 'github' ? h('div', { class: 'alert success', role: 'status' }, 'GitHub linked.')
      : q.get('error') === 'github_taken' ? h('div', { class: 'alert error', role: 'alert' }, 'This GitHub account is already linked to another Hostify account.') : null;

    const name = h('input', { name: 'name', type: 'text', value: me.name, maxlength: 60, autocomplete: 'name' });
    const email = h('input', { name: 'email', type: 'email', value: me.email || '', autocomplete: 'email' });
    const saveProfile = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
    const profile = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Profile')),
      h('div', { class: 'card-body' }, h('div', { class: 'field' }, h('label', null, 'Display name'), name), h('div', { class: 'field' }, h('label', null, 'Email'), email)),
      h('div', { class: 'card-foot' }, h('span', { class: 'muted small' }, 'Joined ' + new Date(me.createdAt).toLocaleDateString('en-US')), saveProfile));
    profile.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(saveProfile, true);
      try { me = (await api('PATCH', '/api/auth/me', { name: name.value, email: email.value })).user; toast('Profile saved.'); }
      catch (err) { fieldError(profile, err); }
      finally { busy(saveProfile, false); }
    });

    const cur = h('input', { name: 'current', type: 'password', autocomplete: 'current-password' });
    const nxt = h('input', { name: 'next', type: 'password', autocomplete: 'new-password', minlength: 8 });
    const savePw = h('button', { class: 'btn primary', type: 'submit' }, me.hasPassword ? 'Change password' : 'Set password');
    const pwForm = h('form', { class: 'card', novalidate: true },
      h('div', { class: 'card-head' }, h('h2', null, 'Password')),
      h('div', { class: 'card-body' },
        me.hasPassword ? h('div', { class: 'field' }, h('label', null, 'Current password'), cur) : h('p', { class: 'muted small', style: 'margin-bottom:16px' }, 'You sign in with GitHub. Set a password to also sign in with your email.'),
        h('div', { class: 'field' }, h('label', null, 'New password'), nxt, h('p', { class: 'hint' }, 'At least 8 characters. Other devices will be signed out.'))),
      h('div', { class: 'card-foot' }, h('span'), savePw));
    pwForm.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(savePw, true);
      try { await api('POST', '/api/auth/password', { current: cur.value, next: nxt.value }); toast('Password updated.'); me.hasPassword = true; render(); }
      catch (err) { fieldError(pwForm, err); busy(savePw, false); }
    });

    const gh = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'GitHub')),
      h('div', { class: 'card-body' }, me.github
        ? h('div', { class: 'row' }, icon('github'), h('span', null, 'Linked as ', h('strong', { text: '@' + me.github })), h('span', { class: 'spacer' }),
          h('a', { class: 'btn sm', href: '/auth/github' }, 'Re-authorize'),
          h('button', { class: 'btn sm danger', type: 'button', onclick: async () => {
            if (!(await confirmDialog({ title: 'Unlink GitHub?', text: 'Private repos cannot be deployed until you link it again.', ok: 'Unlink', danger: true }))) return;
            try { await api('DELETE', '/api/auth/github', {}); me.github = null; toast('GitHub unlinked.'); render(); } catch (e) { toast(e.message, 'error'); }
          } }, 'Unlink'))
        : meta.github ? h('div', { class: 'row' }, h('p', { class: 'muted grow' }, 'Link GitHub to deploy private repos and install webhooks automatically.'), h('a', { class: 'btn', href: '/auth/github' }, icon('github'), 'Link GitHub'))
          : h('p', { class: 'muted' }, 'GitHub OAuth is not enabled on this server. Public repos still deploy normally.')));

    const sessList = h('ul', { class: 'list' }, sessions.map((s) => h('li', null,
      h('div', { class: 'grow' }, h('div', { class: 'truncate small', text: s.userAgent || 'Unknown device' }), h('div', { class: 'muted small', text: 'Active ' + ago(s.lastSeen) })),
      s.current ? h('span', { class: 'badge ready', text: 'This device' }) : null)));
    const sess = h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', null, 'Sessions'), h('span', { class: 'muted small', text: sessions.length + (sessions.length === 1 ? ' device' : ' devices') })),
      sessList,
      h('div', { class: 'card-foot' },
        h('button', { class: 'btn sm', type: 'button', disabled: sessions.length < 2, onclick: async () => { await api('POST', '/api/auth/logout-all', { keepCurrent: true }); toast('Other devices signed out.'); render(); } }, 'Sign out other devices'),
        h('button', { class: 'btn sm danger', type: 'button', onclick: async () => {
          if (!(await confirmDialog({ title: 'Sign out everywhere?', text: 'You will need to sign in again on every device, including this one.', ok: 'Sign out all', danger: true }))) return;
          await api('POST', '/api/auth/logout-all', {}); me = null; go('/login', true);
        } }, icon('logout'), 'Sign out everywhere')));

    const delPw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Password to confirm' });
    const danger = h('section', { class: 'card danger-zone' },
      h('div', { class: 'card-head' }, h('h2', null, 'Delete account')),
      h('div', { class: 'card-body' }, h('p', { class: 'muted', style: 'margin-bottom:12px' }, 'Permanently deletes your account with all projects, deployments, KV data and logs.'), me.hasPassword ? h('div', { class: 'field' }, h('label', null, 'Enter your password to confirm'), delPw) : null),
      h('div', { class: 'card-foot' }, h('span'), h('button', { class: 'btn danger solid', type: 'button', onclick: async () => {
        if (!(await confirmDialog({ title: 'Delete your account?', text: 'This cannot be undone.', typeToConfirm: 'delete my account', ok: 'Delete account', danger: true }))) return;
        try { await api('DELETE', '/api/auth/me', { password: delPw.value }); me = null; toast('Account deleted.'); location.href = '/'; } catch (e) { toast(e.message, 'error'); }
      } }, 'Delete account…')));

    return shell(h('div', { class: 'page', style: 'max-width:760px' },
      h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Account'), h('p', { class: 'muted', text: me.email || '@' + me.github }))),
      h('div', { class: 'stack' }, msg, profile, gh, pwForm, sess, danger)), 'account');
  }, { auth: true });

  // ---------- Admin ----------
  route('/dashboard/admin', async () => {
    if (!me.admin) throw new Error('Admins only.');
    const r = await api('GET', '/api/admin/overview');
    const stat = (label, v) => h('div', { class: 'card card-body' }, h('div', { class: 'muted small', text: label }), h('div', { style: 'font-size:1.5rem;font-weight:700', text: String(v) }));
    const projRows = r.projects.map((p) => {
      const btn = h('button', { class: 'btn sm ' + (p.disabled ? '' : 'danger'), type: 'button' }, p.disabled ? 'Unsuspend' : 'Suspend');
      btn.addEventListener('click', async () => {
        let reason = '';
        if (!p.disabled) { reason = window.prompt('Reason (shown to the project owner):', 'Terms of Service violation') ; if (reason === null) return; }
        await api('POST', '/api/admin/projects/' + p.slug + '/disable', { disabled: !p.disabled, reason }); render();
      });
      return h('tr', null, h('td', null, h('a', { href: p.url, target: '_blank', rel: 'noopener', text: p.slug })), h('td', { text: p.owner || '' }), h('td', { text: p.repo || 'upload' }), h('td', null, p.disabled ? h('span', { class: 'badge error', text: 'Suspended' }) : p.latest ? stateBadge(p.latest.state) : '—'), h('td', null, btn));
    });
    const userRows = r.users.map((u) => {
      const btn = u.id === me.id ? null : h('button', { class: 'btn sm ' + (u.disabled ? '' : 'danger'), type: 'button' }, u.disabled ? 'Unsuspend' : 'Suspend');
      if (btn) btn.addEventListener('click', async () => { await api('POST', '/api/admin/users/' + u.id + '/disable', { disabled: !u.disabled }); render(); });
      // Build permission: admins always; everyone when builds run in the sandbox (or BUILD_FOR=all).
      const buildToggle = u.admin || r.buildEveryone || r.buildFor === 'off'
        ? h('span', { class: 'muted small', text: u.canBuild ? 'Yes' : 'No' })
        : h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: u.canBuild, onchange: async (e) => { await api('POST', '/api/admin/users/' + u.id + '/build', { canBuild: e.target.checked }); toast(e.target.checked ? 'Builds enabled.' : 'Builds disabled.'); } }), 'Allow builds');
      return h('tr', null, h('td', { text: u.email || '@' + u.github_login }), h('td', { text: String(u.projects) }), h('td', { text: new Date(u.created_at).toLocaleDateString('en-US') }), h('td', null, buildToggle), h('td', null, u.disabled ? h('span', { class: 'badge error', text: 'Suspended' }) : h('span', { class: 'badge ready', text: 'Active' })), h('td', null, btn));
    });
    // ---- Base domains ----
    const domRows = r.domains.map((d) => {
      const del = d.isDefault ? h('span', { class: 'muted small', text: 'Default' }) : h('button', { class: 'btn sm danger', type: 'button' }, 'Delete');
      if (!d.isDefault) del.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Delete ' + d.name + '?', text: d.projects + ' project(s) using this domain will move to the default domain.', ok: 'Delete', danger: true }))) return;
        await api('DELETE', '/api/admin/domains/' + encodeURIComponent(d.name)); toast('Deleted.'); render();
      });
      return h('tr', null, h('td', null, h('code', { text: '*.' + d.name })), h('td', { text: String(d.projects) }), h('td', null, del));
    });
    const newDom = h('input', { type: 'text', placeholder: 'e.g. example.com', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'New domain' });
    const addDom = h('button', { class: 'btn', type: 'submit' }, icon('plus'), 'Add domain');
    const domForm = h('form', { class: 'row', novalidate: true, style: 'flex-wrap:nowrap' }, newDom, addDom);
    domForm.addEventListener('submit', async (e) => {
      e.preventDefault(); busy(addDom, true);
      try { await api('POST', '/api/admin/domains', { domain: newDom.value }); toast('Domain added.'); render(); }
      catch (err) { toast(err.message, 'error'); } finally { busy(addDom, false); }
    });
    const domCard = h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Project domains')),
      h('div', { class: 'card-body stack', style: 'gap:16px' },
        h('p', { class: 'muted small' }, 'Users pick one of these domains when creating or editing a project. Each domain needs * and @ DNS records pointing to the server (same proxy and port setup as the existing domain).'),
        domForm),
      h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Domain', 'Projects', ''].map((x) => h('th', { text: x })))), h('tbody', null, domRows))));
    return shell(h('div', { class: 'page' },
      h('div', { class: 'page-head' }, h('h1', null, 'Admin')),
      h('div', { class: 'meta-grid', style: 'margin-bottom:24px' }, stat('Users', r.stats.users), stat('Projects', r.stats.projects), stat('Deployment storage', bytes(r.stats.storage)), stat('Function calls (24h)', r.stats.invocations24h)),
      h('div', { class: 'stack' },
        h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Projects')), h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Name', 'Owner', 'Source', 'Status', ''].map((x) => h('th', { text: x })))), h('tbody', null, projRows)))),
        domCard,
        h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', null, 'Users'), h('span', { class: 'muted small', text: r.sandbox && r.sandbox.ready ? 'Builds run in the sandbox; everyone can build' : 'Build sandbox: ' + (r.sandbox ? r.sandbox.reason : '?') })), h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Account', 'Projects', 'Joined', 'Build', 'Status', ''].map((x) => h('th', { text: x })))), h('tbody', null, userRows)))))), 'admin');
  }, { auth: true });

  // ---------- Boot ----------
  api('GET', '/api/auth/me', undefined, { allow401: true }).then((r) => {
    me = r.user;
    meta = r;
    render();
  }).catch((e) => {
    document.getElementById('app').replaceChildren(h('div', { class: 'page' }, h('div', { class: 'alert error', role: 'alert' }, e.message)));
  });
})();
