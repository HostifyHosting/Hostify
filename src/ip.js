'use strict';
const config = require('./config');

/** The real client IP. Proxy headers are trusted only when TRUST_PROXY is set. */
function clientIp(req) {
  if (config.trustProxy === 'cloudflare') {
    const cf = req.headers['cf-connecting-ip'];
    if (typeof cf === 'string' && cf) return cf.trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

/** Simple in-memory rate limiter (sliding window). */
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
    /** Returns seconds to wait if over the limit, or 0 if allowed (and records the hit). */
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

/** Express middleware: generic per-IP rate limit. */
function rateLimit(opts) {
  const limiter = createLimiter(opts);
  return (req, res, next) => {
    const wait = limiter.hit(clientIp(req));
    if (wait) {
      res.set('Retry-After', String(wait));
      return res.status(429).json({ error: `Too many requests. Try again in ${wait} s.` });
    }
    next();
  };
}

module.exports = { clientIp, createLimiter, rateLimit };
