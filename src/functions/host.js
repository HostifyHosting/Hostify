'use strict';
// Host-side functions the sandbox may call: fetch (with SSRF protection), KV, sleep, crypto, URL…
const fs = require('fs');
const path = require('path');
const net = require('net');
const dns = require('dns');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const config = require('../config');
const { get, all, run } = require('../db');

// ---- SSRF protection: functions cannot call private networks or the server itself ----
const blocked = new net.BlockList();
for (const [a, p] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['2001:db8::', 32]]) blocked.addSubnet(a, p, 'ipv6');
for (const ip of (process.env.FN_BLOCK_IPS || '').split(',').map((s) => s.trim()).filter(Boolean)) {
  blocked.addAddress(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
}

function isBlocked(ip) {
  if (net.isIPv6(ip)) {
    const m = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (m) return blocked.check(m[1], 'ipv4');
    return blocked.check(ip, 'ipv6');
  }
  return blocked.check(ip, 'ipv4');
}

function safeLookup(hostname, options, cb) {
  dns.lookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    const ok = addrs.filter((a) => !isBlocked(a.address));
    if (!ok.length) return cb(Object.assign(new Error(`Requests to private addresses are not allowed (${hostname}).`), { code: 'EBLOCKED' }));
    if (options && options.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}

const MAX_FETCH_BYTES = 25 * 1024 * 1024;
const BAD_REQ_HEADERS = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'keep-alive', 'upgrade', 'proxy-authorization', 'te', 'trailer', 'expect']);

function doRequest(urlStr, opts, msLeft) {
  return new Promise((resolve, reject) => {
    let url;
    try { url = new URL(urlStr); } catch { return reject(new Error('Invalid URL: ' + urlStr)); }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return reject(new Error('fetch only supports http/https.'));
    if (net.isIP(url.hostname.replace(/^\[|\]$/g, '')) && isBlocked(url.hostname.replace(/^\[|\]$/g, ''))) {
      return reject(new Error('Requests to private addresses are not allowed.'));
    }
    const lib = url.protocol === 'https:' ? https : http;
    const headers = {};
    for (const [k, v] of opts.headers || []) if (!BAD_REQ_HEADERS.has(String(k).toLowerCase())) headers[k] = v;
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'user-agent')) headers['user-agent'] = 'Hostify-Function/1.0';
    headers['accept-encoding'] = 'identity';
    headers['x-hostify-depth'] = String(opts.depth + 1);
    const body = opts.body != null ? Buffer.from(opts.body, 'latin1') : null;
    if (body) headers['content-length'] = String(body.length);
    const req = lib.request(url, { method: opts.method, headers, lookup: safeLookup, timeout: msLeft, agent: false }, (res) => {
      const chunks = [];
      let total = 0;
      res.on('data', (c) => {
        total += c.length;
        if (total > MAX_FETCH_BYTES) { req.destroy(new Error('fetch response too large (max 25 MB).')); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve({ status: res.statusCode, statusText: res.statusMessage || '', headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('fetch timed out.')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function create({ projectId, deadline, root, resolveInside, depth = 0 }) {
  let fetches = 0;
  let closed = false;
  const timers = new Set();

  async function fetchOp(a) {
    if (++fetches > config.fnFetchLimit) throw new Error(`At most ${config.fnFetchLimit} fetches per invocation.`);
    let url = a.url;
    let method = a.method || 'GET';
    let body = a.body;
    for (let hop = 0; hop <= 5; hop++) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error('Out of time.');
      const r = await doRequest(url, { method, headers: a.headers, body, depth }, Math.min(left, 15000));
      if ([301, 302, 303, 307, 308].includes(r.status) && r.headers.location && hop < 5) {
        url = new URL(r.headers.location, url).href;
        if (r.status === 303 || ((r.status === 301 || r.status === 302) && method === 'POST')) { method = 'GET'; body = null; }
        continue;
      }
      const headers = [];
      for (const [k, v] of Object.entries(r.headers)) for (const x of [].concat(v)) headers.push([k, String(x)]);
      return { status: r.status, statusText: r.statusText, headers, body: r.body.toString('latin1'), url, redirected: hop > 0 };
    }
    throw new Error('Too many redirects.');
  }

  function kvGet({ key }) {
    const row = get('SELECT value, expires_at FROM kv WHERE project_id = ? AND key = ?', projectId, key);
    if (!row) return null;
    if (row.expires_at && row.expires_at < Date.now()) { run('DELETE FROM kv WHERE project_id = ? AND key = ?', projectId, key); return null; }
    return row.value;
  }
  function checkKey(key) {
    if (!key || Buffer.byteLength(key) > 512) throw new Error('KV keys must be 1–512 bytes.');
  }
  function kvSet({ key, value, ttl }) {
    checkKey(key);
    const size = Buffer.byteLength(key) + Buffer.byteLength(value);
    if (Buffer.byteLength(value) > 256 * 1024) throw new Error('KV values are limited to 256 KB.');
    const used = get('SELECT COALESCE(SUM(size),0) AS n FROM kv WHERE project_id = ? AND key != ?', projectId, key).n;
    if (used + size > config.kvQuotaBytes) throw new Error(`KV storage is full (max ${Math.round(config.kvQuotaBytes / 1048576)} MB per project).`);
    const exp = ttl && ttl > 0 ? Date.now() + ttl * 1000 : null;
    run(`INSERT INTO kv (project_id, key, value, size, expires_at, updated_at) VALUES (?,?,?,?,?,?)
         ON CONFLICT(project_id, key) DO UPDATE SET value = excluded.value, size = excluded.size, expires_at = excluded.expires_at, updated_at = excluded.updated_at`,
    projectId, key, value, size, exp, Date.now());
    return true;
  }

  const ops = {
    fetch: fetchOp,
    sleep: (ms) => new Promise((resolve) => {
      const t = setTimeout(() => { timers.delete(t); resolve(true); }, Math.min(Number(ms) || 0, Math.max(0, deadline - Date.now())));
      timers.add(t);
    }),
    'kv.get': kvGet,
    'kv.set': kvSet,
    'kv.delete': ({ key }) => run('DELETE FROM kv WHERE project_id = ? AND key = ?', projectId, key).changes > 0,
    'kv.list': ({ prefix, limit, cursor }) => {
      const n = Math.min(Math.max(Number(limit) || 100, 1), 1000);
      const p = String(prefix || '');
      const rows = all(
        'SELECT key, expires_at FROM kv WHERE project_id = ? AND key >= ? AND key > ? AND substr(key, 1, ?) = ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT ?',
        projectId, p, String(cursor || ''), p.length, p, Date.now(), n + 1,
      );
      const keys = rows.slice(0, n).map((r) => ({ key: r.key, expiresAt: r.expires_at }));
      return { keys, cursor: rows.length > n ? keys[keys.length - 1].key : null };
    },
    'kv.incr': ({ key, by }) => {
      checkKey(key);
      const cur = kvGet({ key });
      const n = (cur == null ? 0 : Number(JSON.parse(cur)) || 0) + (Number(by) || 0);
      kvSet({ key, value: JSON.stringify(n), ttl: null });
      return n;
    },
  };

  const syncOps = {
    uuid: () => crypto.randomUUID(),
    random: (n) => crypto.randomBytes(Math.min(Math.max(Number(n) || 0, 0), 65536)).toString('latin1'),
    btoa: (s) => {
      if (/[^\x00-\xff]/.test(s)) throw new Error('btoa: string contains characters outside Latin1.');
      return Buffer.from(s, 'latin1').toString('base64');
    },
    atob: (s) => Buffer.from(String(s).replace(/\s+/g, ''), 'base64').toString('latin1'),
    hash: ({ alg, data, enc }) => crypto.createHash(alg).update(Buffer.from(data, 'latin1')).digest(enc === 'base64' ? 'base64' : enc === 'base64url' ? 'base64url' : 'hex'),
    hmac: ({ alg, key, data, enc }) => crypto.createHmac(alg, Buffer.from(key, 'latin1')).update(Buffer.from(data, 'latin1')).digest(enc === 'base64' ? 'base64' : enc === 'base64url' ? 'base64url' : 'hex'),
    url: ({ url, base }) => {
      const u = base == null ? new URL(url) : new URL(url, base);
      return { protocol: u.protocol, username: u.username, password: u.password, host: u.host, hostname: u.hostname, port: u.port, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash };
    },
    resolve: ({ from, spec }) => {
      const r = resolveInside(root, String(from).replace(/^\/+/, ''), spec);
      if (!r) throw new Error(spec.startsWith('.') || spec.startsWith('/') ? `Module "${spec}" not found` : `Package "${spec}" is not supported (only project files and "hostify" can be required).`);
      return { path: r, source: fs.readFileSync(path.join(root, r), 'utf8'), json: r.endsWith('.json') };
    },
  };

  return {
    async call(op, args) {
      try {
        if (closed) throw new Error('closed');
        if (!ops[op]) throw new Error('Unsupported operation: ' + op);
        return { ok: true, value: await ops[op](args) };
      } catch (e) {
        return { ok: false, error: e.code === 'ENOTFOUND' ? 'Could not resolve the hostname.' : String(e.message || e) };
      }
    },
    sync(op, args) {
      try {
        if (!syncOps[op]) throw new Error('Unsupported operation: ' + op);
        return JSON.stringify({ ok: true, value: syncOps[op](args) });
      } catch (e) {
        return JSON.stringify({ ok: false, error: String(e.message || e) });
      }
    },
    close() {
      closed = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
  };
}

// Periodically purge expired KV entries.
setInterval(() => run('DELETE FROM kv WHERE expires_at IS NOT NULL AND expires_at < ?', Date.now()), 10 * 60 * 1000).unref();

module.exports = { create, isBlocked };
