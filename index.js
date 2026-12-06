'use strict';
const path = require('path');
const express = require('express');
const config = require('./src/config');
const store = require('./src/store');
const auth = require('./src/auth');
const { jsonErrors } = require('./src/http');
const playgroundApi = require('./src/routes/api');
const { router: siteRouter } = require('./src/routes/site');
const { router: authApi, oauth } = require('./src/routes/auth');
const { router: projectsApi, admin: adminApi, hooks } = require('./src/routes/projects');
const { hosting } = require('./src/hosting');

store.load();
setInterval(() => store.sweep(), 30 * 1000).unref();

const app = express();
app.disable('x-powered-by');
// "1" = tin 1 lớp proxy (nginx/Cloudflare) cho req.ip và req.protocol.
if (config.trustProxy) app.set('trust proxy', 1);

// 1. Project của người dùng: <slug>.PROJECTS_DOMAIN
app.use(hosting);

// 2. Playground: trang tạm 20 phút (domain riêng nếu có).
app.use(siteRouter);
if (config.siteOrigin && config.publicOrigin) {
  const siteHost = new URL(config.siteOrigin).host;
  app.use((req, res, next) => (req.get('host') === siteHost ? res.redirect(302, config.publicOrigin + req.originalUrl) : next()));
}

// 3. Trang chính Hostify.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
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
  // Playground tự quản CSP riêng (iframe srcdoc của người dùng thừa hưởng CSP trang cha).
  if (!req.path.startsWith('/play') && !req.path.startsWith('/api/sites')) res.set('Content-Security-Policy', CSP);
  next();
});

app.use('/api/hooks', hooks, jsonErrors);
app.use(auth.loadUser);
app.use('/api/auth', express.json({ limit: '64kb' }), auth.csrf, authApi, jsonErrors);
app.use('/api/admin', express.json({ limit: '64kb' }), auth.csrf, adminApi, jsonErrors);
const platformApi = express.Router();
platformApi.use(auth.csrf, (req, res, next) => (req.path.endsWith('/upload') ? next() : express.json({ limit: '256kb' })(req, res, next)), projectsApi);
platformApi.use(jsonErrors);
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/sites') || req.path.startsWith('/report') || req.path === '/config') return next();
  platformApi(req, res, next);
});
app.use('/api', playgroundApi);
app.use('/auth', oauth, jsonErrors);

const pub = path.join(__dirname, 'public');
const html = (file) => (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(pub, file));
app.get('/', html('index.html'));
app.get(['/play', '/play/'], html('play.html'));
app.get('/report/:id', html('report.html'));
app.get(['/login', '/signup', '/dashboard', '/dashboard/*'], html('app.html'));
app.get('/healthz', (req, res) => res.json({ ok: true, active: store.size }));
app.use(express.static(pub, { maxAge: 0, index: false }));
app.use((req, res) => res.status(404).type('text').send('Không tìm thấy'));

app.listen(config.port, config.host, () => {
  console.log(`[hostify] chạy tại http://${config.host}:${config.port} · project: *.${config.projectsDomain}`);
});
