(function () {
  'use strict';

  var DRAFT_KEY = 'hostify:draft';
  var SESSION_KEY = 'hostify:session';
  var cfg = { ttlMs: 20 * 60 * 1000, maxBytes: 200 * 1024 };

  var TEMPLATE = {
    html: '<main>\n  <h1>Xin chào từ Hostify 👋</h1>\n  <p>Sửa HTML, CSS, JS bên trái rồi bấm <b>Đăng lên mạng</b>.</p>\n  <button id="btn">Bấm thử</button>\n</main>\n',
    css: 'body {\n  font-family: system-ui, sans-serif;\n  min-height: 100vh;\n  margin: 0;\n  display: grid;\n  place-items: center;\n  background: linear-gradient(135deg, #0066cc, #30d158);\n  color: white;\n  text-align: center;\n}\n\nbutton {\n  font-size: 16px;\n  padding: 10px 18px;\n  border: 0;\n  border-radius: 999px;\n  cursor: pointer;\n}\n',
    js: "let n = 0;\ndocument.getElementById('btn').addEventListener('click', (e) => {\n  n++;\n  e.target.textContent = 'Đã bấm ' + n + ' lần';\n});\n",
  };

  // ---------- lưu trữ an toàn ----------
  function load(key) {
    try {
      var raw = localStorage.getItem(key);
      // Giữ bản nháp/phiên của người dùng từ thời tên cũ GoOnline.
      if (raw == null) raw = localStorage.getItem(key.replace('hostify:', 'goonline:'));
      return JSON.parse(raw || 'null');
    } catch (e) { return null; }
  }
  function save(key, val) {
    try { val == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* bỏ qua */ }
  }

  // ---------- DOM ----------
  var $ = function (id) { return document.getElementById(id); };
  var publishBtn = $('publishBtn'), publishLabel = $('publishLabel'), newBtn = $('newBtn');
  var copyBtn = $('copyBtn'), deleteBtn = $('deleteBtn');
  var livePanel = $('livePanel'), liveLink = $('liveLink'), timerEl = $('timer'), remainingEl = $('remaining');
  var fuse = $('fuse'), fuseFill = $('fuseFill');
  var statusEl = $('status'), statusText = $('statusText'), sizeEl = $('size'), preview = $('preview');
  var workspace = document.querySelector('.workspace');

  // ---------- HUD (thông báo nhẹ, có thể kèm hành động) ----------
  var hud = $('toast'), hudText = $('toastText'), hudAction = $('toastAction'), hudTimer, hudHandler;
  function toast(msg, opts) {
    opts = opts || {};
    hudText.textContent = msg;
    hud.className = 'hud' + (opts.error ? ' error' : '');
    hud.setAttribute('role', opts.error ? 'alert' : 'status');
    hudHandler = opts.onAction || null;
    hudAction.textContent = opts.action || '';
    hudAction.classList.toggle('hidden', !opts.action);
    clearTimeout(hudTimer);
    hudTimer = setTimeout(hideToast, opts.action ? 6000 : 3500);
  }
  function hideToast() { hud.className = 'hud hidden'; hudHandler = null; }
  hudAction.addEventListener('click', function () {
    var h = hudHandler;
    hideToast();
    if (h) h();
  });

  // ---------- editor ----------
  var draft = load(DRAFT_KEY) || TEMPLATE;
  var modes = { html: 'htmlmixed', css: 'css', js: 'javascript' };
  var editors = {};
  ['html', 'css', 'js'].forEach(function (k) {
    var host = document.querySelector('[data-editor="' + k + '"]');
    editors[k] = CodeMirror(host, {
      value: draft[k] || '',
      mode: modes[k],
      lineNumbers: true,
      tabSize: 2,
      indentUnit: 2,
      lineWrapping: true,
      screenReaderLabel: 'Mã ' + k.toUpperCase(),
    });
    editors[k].on('change', onChange);
  });

  function content() {
    return { html: editors.html.getValue(), css: editors.css.getValue(), js: editors.js.getValue() };
  }
  function setContent(c) {
    ['html', 'css', 'js'].forEach(function (k) { editors[k].setValue(c[k] || ''); });
  }

  function selectSeg(group, active) {
    group.forEach(function (b) {
      var on = b === active;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  var langTabs = Array.prototype.slice.call(document.querySelectorAll('.seg[data-tab]'));
  langTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var k = tab.dataset.tab;
      selectSeg(langTabs, tab);
      document.querySelectorAll('[data-editor]').forEach(function (el) { el.classList.toggle('hidden', el.dataset.editor !== k); });
      editors[k].refresh();
      editors[k].focus();
    });
  });

  var viewTabs = Array.prototype.slice.call(document.querySelectorAll('.seg[data-view]'));
  viewTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      selectSeg(viewTabs, tab);
      workspace.dataset.view = tab.dataset.view;
      if (tab.dataset.view === 'code') Object.keys(editors).forEach(function (k) { editors[k].refresh(); });
      else renderPreview();
    });
  });

  // ---------- xem trước ----------
  function compose(c) {
    var css = '<style>' + c.css.replace(/<\/style/gi, '<\\/style') + '</style>';
    var js = '<script>' + c.js.replace(/<\/script/gi, '<\\/script') + '<\/script>';
    var html = c.html;
    if (!/<html[\s>]/i.test(html)) {
      html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>' + html + '</body></html>';
    }
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, css + '</head>') : css + html;
    var i = html.toLowerCase().lastIndexOf('</body>');
    return i >= 0 ? html.slice(0, i) + js + html.slice(i) : html + js;
  }

  var dirty = false, busy = false, previewTimer;
  function onChange() {
    dirty = true;
    var c = content();
    save(DRAFT_KEY, c);
    updateSize(c);
    updateButtons();
    updateStatus();
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 350);
  }
  function renderPreview() { preview.srcdoc = compose(content()); }

  function updateSize(c) {
    var bytes = new Blob([c.html + c.css + c.js]).size;
    var over = bytes > cfg.maxBytes;
    sizeEl.textContent = (bytes / 1024).toFixed(1) + ' / ' + Math.round(cfg.maxBytes / 1024) + ' KB' + (over ? ' · quá giới hạn' : '');
    sizeEl.classList.toggle('over', over);
  }

  // ---------- phiên đang online ----------
  var session = load(SESSION_KEY); // {id, token, url, expiresAt, skew, total}
  var tickTimer;

  function remaining() { return session ? session.expiresAt - (Date.now() - (session.skew || 0)) : 0; }
  function alive() { return !!session && remaining() > 0; }

  function setSession(s) {
    session = s;
    save(SESSION_KEY, s);
    renderSession();
  }

  function renderSession() {
    clearInterval(tickTimer);
    if (!alive()) {
      if (session) {
        session = null;
        save(SESSION_KEY, null);
        dirty = true;
        toast('Link đã hết hạn và bị xoá. Bấm Đăng lên mạng để tạo link mới.');
      }
      livePanel.classList.add('hidden');
      fuseFill.style.width = '0';
      updateButtons();
      updateStatus();
      return;
    }
    livePanel.classList.remove('hidden');
    liveLink.href = session.url;
    liveLink.textContent = session.url.replace(/^https?:\/\//, '');
    tick();
    tickTimer = setInterval(tick, 1000);
    updateButtons();
  }

  function tick() {
    var ms = remaining();
    if (ms <= 0) return renderSession();
    var s = Math.ceil(ms / 1000);
    var warn = s <= 180 && s > 60, end = s <= 60;
    timerEl.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    remainingEl.classList.toggle('warn', warn);
    remainingEl.classList.toggle('end', end);
    fuse.classList.toggle('warn', warn);
    fuse.classList.toggle('end', end);
    fuseFill.style.width = Math.max(0, Math.min(100, (ms / (session.total || cfg.ttlMs)) * 100)) + '%';
    updateStatus();
  }

  function updateStatus() {
    var live = alive();
    statusEl.classList.toggle('live', live);
    if (!live) statusText.textContent = 'Bản nháp · chưa đăng';
    else statusText.textContent = dirty ? 'Đang online · có thay đổi chưa cập nhật' : 'Đang online · còn ' + timerEl.textContent;
  }

  function updateButtons() {
    var live = alive();
    var label;
    if (busy) label = live ? 'Đang cập nhật…' : 'Đang đăng…';
    else if (live) label = dirty ? 'Cập nhật' : 'Đã đăng';
    else label = 'Đăng lên mạng';
    publishLabel.textContent = label;
    publishBtn.classList.toggle('busy', busy);
    publishBtn.disabled = busy || (live && !dirty);
    publishBtn.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  // ---------- API ----------
  function api(method, url, body) {
    var headers = { 'Content-Type': 'application/json' };
    if (session && session.token) headers['X-Edit-Token'] = session.token;
    return fetch(url, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      if (r.status === 204) return {};
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var err = new Error(data.error || 'Máy chủ trả về lỗi ' + r.status + '. Thử lại sau ít phút.');
          err.status = r.status;
          throw err;
        }
        return data;
      });
    });
  }

  function fromServer(data, token, total) {
    return {
      id: data.id,
      token: token,
      url: data.url,
      expiresAt: data.expiresAt,
      skew: Date.now() - data.serverNow,
      total: total || data.expiresAt - data.serverNow,
    };
  }

  publishBtn.addEventListener('click', function () {
    if (busy) return;
    busy = true;
    updateButtons();
    var c = content();
    var wasLive = alive();
    var req = wasLive
      ? api('PUT', '/api/sites/' + session.id, c).then(function (d) {
          dirty = false;
          setSession(fromServer(d, session.token, session.total));
          toast('Đã cập nhật trang.');
        })
      : api('POST', '/api/sites', c).then(function (d) {
          dirty = false;
          setSession(fromServer(d, d.editToken));
          toast('Đã đăng. Link sống ' + Math.round(cfg.ttlMs / 60000) + ' phút.', { action: 'Mở trang', onAction: function () { window.open(d.url, '_blank', 'noopener'); } });
        });
    req
      .catch(function (e) {
        if (e.status === 410 || e.status === 403) { session = null; save(SESSION_KEY, null); renderSession(); }
        toast(e.message || 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', { error: true });
      })
      .then(function () {
        busy = false;
        updateButtons();
        updateStatus();
      });
  });

  copyBtn.addEventListener('click', function () {
    if (!session) return;
    var done = function () { toast('Đã sao chép link.'); };
    if (navigator.clipboard) navigator.clipboard.writeText(session.url).then(done, function () { prompt('Sao chép link:', session.url); });
    else prompt('Sao chép link:', session.url);
  });

  // Xoá là hành động không hoàn tác được → hỏi lại, có nút Huỷ.
  deleteBtn.addEventListener('click', function () {
    if (!alive() || !confirm('Xoá trang này ngay?\n\nLink sẽ ngừng hoạt động và không khôi phục được. Mã nguồn trong editor vẫn được giữ.')) return;
    api('DELETE', '/api/sites/' + session.id)
      .catch(function (e) { if (e.status !== 410) throw e; })
      .then(function () {
        session = null;
        save(SESSION_KEY, null);
        dirty = true;
        renderSession();
        toast('Đã xoá trang.');
      })
      .catch(function (e) { toast(e.message, { error: true }); });
  });

  // Trang mới hoàn tác được → không hỏi, thay bằng nút Hoàn tác.
  newBtn.addEventListener('click', function () {
    var prev = { content: content(), session: session, dirty: dirty };
    session = null;
    save(SESSION_KEY, null);
    setContent(TEMPLATE);
    dirty = true;
    renderSession();
    toast(prev.session ? 'Đã tạo trang mới. Link cũ vẫn sống đến khi hết hạn.' : 'Đã tạo trang mới.', {
      action: 'Hoàn tác',
      onAction: function () {
        setContent(prev.content);
        dirty = prev.dirty;
        setSession(prev.session && prev.session.expiresAt > Date.now() ? prev.session : null);
        updateButtons();
        updateStatus();
      },
    });
  });

  // ⌘/Ctrl + S để đăng hoặc cập nhật
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!publishBtn.disabled) publishBtn.click();
    }
  });

  // ---------- khởi động ----------
  fetch('/api/config').then(function (r) { return r.json(); }).then(function (c) {
    cfg = c;
    $('ttlText').textContent = Math.round(c.ttlMs / 60000);
    updateSize(content());
  }).catch(function () {});

  dirty = !alive();
  updateSize(content());
  renderPreview();
  renderSession();
  updateStatus();
})();
