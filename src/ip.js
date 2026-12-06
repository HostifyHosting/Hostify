'use strict';
const config = require('./config');

/** IP thật của client. Chỉ tin header của proxy khi TRUST_PROXY được bật. */
function clientIp(req) {
  if (config.trustProxy === 'cloudflare') {
    const cf = req.headers['cf-connecting-ip'];
    if (typeof cf === 'string' && cf) return cf.trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

/** Bộ giới hạn tần suất đơn giản trong RAM (cửa sổ trượt). */
function createLimiter({ limit, windowMs }) {
  const hits = new Map(); // key -> timestamps[]
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, arr] of hits) {
      const kept = arr.filter((t) => t > cutoff);
      if (kept.length) hits.set(k, kept);
      else hits.delete(k);
    }
  }, 60 * 1000).unref();

  return {
    /** Trả về số giây phải chờ nếu vượt giới hạn, 0 nếu được phép (và ghi nhận lượt). */
    hit(key) {
      const now = Date.now();
      const arr = (hits.get(key) || []).filter((t) => t > now - windowMs);
      if (arr.length >= limit) {
        hits.set(key, arr);
        return Math.ceil((arr[0] + windowMs - now) / 1000);
      }
      arr.push(now);
      hits.set(key, arr);
      return 0;
    },
  };
}

/** Middleware Express giới hạn chung theo IP. */
function rateLimit(opts) {
  const limiter = createLimiter(opts);
  return (req, res, next) => {
    const wait = limiter.hit(clientIp(req));
    if (wait) {
      res.set('Retry-After', String(wait));
      return res.status(429).json({ error: `Quá nhiều yêu cầu, thử lại sau ${wait} giây.` });
    }
    next();
  };
}

module.exports = { clientIp, createLimiter, rateLimit };
