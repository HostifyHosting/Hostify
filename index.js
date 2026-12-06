'use strict';
const path = require('path');
const express = require('express');
const config = require('./src/config');
const store = require('./src/store');
const apiRouter = require('./src/routes/api');
const { router: siteRouter } = require('./src/routes/site');

store.load();
setInterval(() => store.sweep(), 30 * 1000).unref();

const app = express();
app.disable('x-powered-by');
// "1" = tin 1 lớp proxy (nginx/Cloudflare) cho req.ip và req.protocol.
if (config.trustProxy) app.set('trust proxy', 1);

// Trang người dùng (domain riêng nếu có).
app.use(siteRouter);

// Nếu request tới domain dành cho trang người dùng mà không phải /s/..., đưa về editor.
if (config.siteOrigin && config.publicOrigin) {
  const siteHost = new URL(config.siteOrigin).host;
  app.use((req, res, next) => (req.get('host') === siteHost ? res.redirect(302, config.publicOrigin + '/') : next()));
}

// Header bảo mật cho editor.
app.use((req, res, next) => {
  res.set({
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

app.use('/api', apiRouter);

const pub = path.join(__dirname, 'public');
app.get('/report/:id', (req, res) => res.sendFile(path.join(pub, 'report.html')));
app.get('/healthz', (req, res) => res.json({ ok: true, active: store.size }));
app.use(express.static(pub, { maxAge: 0 }));
app.use((req, res) => res.status(404).send('Không tìm thấy'));

app.listen(config.port, config.host, () => {
  console.log(`[goonline] chạy tại http://${config.host}:${config.port} (TTL ${config.ttlMs / 60000} phút)`);
});
