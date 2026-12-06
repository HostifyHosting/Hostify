'use strict';
const express = require('express');
const config = require('../config');
const store = require('../store');
const { validateContent, HttpError } = require('../validate');
const { clientIp, createLimiter, rateLimit } = require('../ip');

const router = express.Router();
const createLimiterPerIp = createLimiter({ limit: config.createLimit, windowMs: config.createWindowMs });

router.use(rateLimit({ limit: 60, windowMs: 60 * 1000 }));
router.use(express.json({ limit: config.maxBytes + 16 * 1024 }));

function origin(req) {
  return config.publicOrigin || `${req.protocol}://${req.get('host')}`;
}

function siteUrl(req, id) {
  return `${config.siteOrigin || origin(req)}/s/${id}`;
}

function publicMeta(req, meta) {
  return { id: meta.id, url: siteUrl(req, meta.id), expiresAt: meta.expiresAt, serverNow: Date.now() };
}

function requireSite(req) {
  const meta = store.get(req.params.id);
  if (!meta) throw new HttpError(410, 'Trang không tồn tại hoặc đã hết hạn.');
  return meta;
}

function requireOwner(req) {
  const meta = requireSite(req);
  if (!store.checkToken(meta, req.get('x-edit-token'))) throw new HttpError(403, 'Sai mã chỉnh sửa.');
  return meta;
}

router.get('/config', (req, res) => {
  res.json({ ttlMs: config.ttlMs, maxBytes: config.maxBytes, allowConnect: config.allowConnect });
});

router.post('/sites', (req, res) => {
  const content = validateContent(req.body);
  const ip = clientIp(req);
  if (store.size >= config.maxTotalActive) {
    throw new HttpError(503, 'Máy chủ đang đầy, vui lòng thử lại sau ít phút.');
  }
  if (store.countActiveByIp(ip) >= config.maxPerIpActive) {
    throw new HttpError(429, `Bạn đang có ${config.maxPerIpActive} trang còn hạn. Hãy chờ trang cũ hết hạn hoặc xoá bớt.`);
  }
  const wait = createLimiterPerIp.hit(ip);
  if (wait) {
    res.set('Retry-After', String(wait));
    throw new HttpError(429, `Bạn tạo trang quá nhanh, thử lại sau ${wait} giây.`);
  }
  const { meta, token } = store.create(ip, content);
  console.log(`[api] created ${meta.id}`);
  res.status(201).json({ ...publicMeta(req, meta), editToken: token });
});

router.get('/sites/:id', (req, res) => {
  const meta = requireOwner(req);
  res.json({ ...publicMeta(req, meta), content: store.readContent(meta.id) });
});

router.put('/sites/:id', (req, res) => {
  const meta = requireOwner(req);
  const content = validateContent(req.body);
  store.update(meta, content);
  res.json(publicMeta(req, meta));
});

router.delete('/sites/:id', (req, res) => {
  const meta = requireOwner(req);
  store.remove(meta.id, 'deleted by owner');
  res.status(204).end();
});

router.post('/report/:id', rateLimit({ limit: 10, windowMs: 60 * 60 * 1000 }), (req, res) => {
  const meta = requireSite(req);
  const removed = store.report(meta, clientIp(req));
  res.json({ ok: true, removed });
});

router.use((req, res) => res.status(404).json({ error: 'Không tìm thấy.' }));

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  let msg = err.message;
  if (err.type === 'entity.too.large') msg = `Trang quá lớn (tối đa ${config.maxBytes / 1024} KB).`;
  else if (err.type === 'entity.parse.failed') msg = 'Dữ liệu JSON không hợp lệ.';
  else if (status >= 500) msg = 'Lỗi máy chủ.';
  res.status(status).json({ error: msg });
});

module.exports = router;
