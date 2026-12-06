'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('./src/config');
const auth = require('./src/auth');
const { jsonErrors } = require('./src/http');
const { router: authApi, oauth } = require('./src/routes/auth');
const { router: projectsApi, admin: adminApi, hooks } = require('./src/routes/projects');
const { hosting } = require('./src/hosting');
const domains = require('./src/domains');

// Dọn dữ liệu của playground 20 phút cũ (đã bỏ).
fs.rmSync(path.join(config.dataRoot, 'sites'), { recursive: true, force: true });

// Kiểm tra nhanh cấu hình GitHub OAuth (không in secret).
if (config.githubClientId || config.githubClientSecret) {
  const id = config.githubClientId;
  const sec = config.githubClientSecret;
  const problems = [];
  if (!/^(Ov23|Iv1\.|Iv23)[A-Za-z0-9]+$/.test(id) && !/^[0-9a-f]{20}$/.test(id)) problems.push(`GITHUB_CLIENT_ID trông không giống client ID (dài ${id.length} ký tự)`);
  if (/^Iv/.test(id)) problems.push('GITHUB_CLIENT_ID bắt đầu bằng "Iv" là của GitHub App, Hostify cần OAuth App');
  if (!/^[0-9a-f]{40}$/.test(sec)) problems.push(`GITHUB_CLIENT_SECRET phải là 40 ký tự hex, hiện dài ${sec.length} ký tự${/\s/.test(sec) ? ' và có khoảng trắng' : ''}`);
  if (sec === id) problems.push('GITHUB_CLIENT_SECRET đang trùng GITHUB_CLIENT_ID');
  console.log(problems.length ? `[oauth] Cấu hình có vấn đề: ${problems.join('; ')}.` : `[oauth] GitHub OAuth bật (client ${id.slice(0, 8)}…, secret ${sec.length} ký tự hex).`);
}

const app = express();
app.disable('x-powered-by');
// "1" = tin 1 lớp proxy (nginx/Cloudflare) cho req.ip và req.protocol.
if (config.trustProxy) app.set('trust proxy', 1);

// 1. Project của người dùng: <slug>.PROJECTS_DOMAIN
app.use(hosting);

// 2. Domain gốc của project (vd hostify.ccwu.cc, onlinehost.cc.cd) không có trang riêng → về trang chính.
if (config.publicOrigin) {
  const mainHost = new URL(config.publicOrigin).host;
  app.use((req, res, next) => {
    const host = String(req.get('host') || '').toLowerCase();
    if (host !== mainHost && domains.isPlatformApex(host.replace(/:\d+$/, ''))) return res.redirect(302, config.publicOrigin + '/');
    next();
  });
}

// 3. Trang chính Hostify.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https://avatars.githubusercontent.com",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self' https://github.com",
].join('; ');
app.use((req, res, next) => {
  res.set({
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  res.set('Content-Security-Policy', CSP);
  next();
});

app.use('/api/hooks', hooks, jsonErrors);
app.use(auth.loadUser);
app.use('/api/auth', express.json({ limit: '64kb' }), auth.csrf, authApi, jsonErrors);
app.use('/api/admin', express.json({ limit: '64kb' }), auth.csrf, adminApi, jsonErrors);
const platformApi = express.Router();
platformApi.use(auth.csrf, (req, res, next) => (req.path.endsWith('/upload') ? next() : express.json({ limit: '256kb' })(req, res, next)), projectsApi);
platformApi.use(jsonErrors);
app.use('/api', platformApi);
app.use('/api', (req, res) => res.status(404).json({ error: 'Không tìm thấy.' }));
app.use('/auth', oauth, jsonErrors);

const pub = path.join(__dirname, 'public');
// Gắn ?v=<hash nội dung> vào link CSS/JS, để mỗi lần deploy trình duyệt và Cloudflare tải bản mới.
const assetVersion = (() => {
  const h = require('crypto').createHash('sha1');
  for (const f of fs.readdirSync(pub).sort()) if (/\.(js|css|svg)$/.test(f)) h.update(fs.readFileSync(path.join(pub, f)));
  return h.digest('hex').slice(0, 10);
})();
const pages = {};
const html = (file) => (req, res) => {
  pages[file] ??= fs.readFileSync(path.join(pub, file), 'utf8')
    .replace(/((?:href|src)="\/[\w.-]+\.(?:js|css|svg))"/g, `$1?v=${assetVersion}"`);
  res.set('Cache-Control', 'no-cache').type('html').send(pages[file]);
};
app.get('/', html('index.html'));
app.get('/docs', html('docs.html'));
app.get('/terms', html('terms.html'));
app.get('/privacy', html('privacy.html'));
app.get(['/login', '/signup', '/dashboard', '/dashboard/*'], html('app.html'));
app.get('/healthz', (req, res) => res.json({ ok: true }));
app.use(express.static(pub, {
  index: false,
  setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache'),
}));
app.use((req, res) => res.status(404).type('text').send('Không tìm thấy'));

app.listen(config.port, config.host, () => {
  console.log(`[hostify] chạy tại http://${config.host}:${config.port} · project: ${domains.list().map((d) => '*.' + d).join(', ')}`);
  // Thử sandbox build (proot) một lần lúc khởi động.
  const sandbox = require('./src/deploy/sandbox');
  sandbox.selfTest()
    .then((st) => {
      console.log(`[sandbox] ${st.ready ? 'Build chạy trong sandbox: ' : 'Không dùng được sandbox: '}${st.reason} · ${JSON.stringify(sandbox.machine())}`);
      for (const r of st.results) console.log('[sandbox]   ' + JSON.stringify(r));
    })
    .catch((e) => console.log('[sandbox] Lỗi khi tự kiểm tra: ' + e.message));
});
