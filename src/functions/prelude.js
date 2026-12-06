// Mã này chạy BÊN TRONG sandbox QuickJS, trước code của người dùng.
// Nó dựng các API quen thuộc (Response, Headers, URL, fetch, console, setTimeout, TextEncoder…)
// dựa trên vài hàm host: __host_call (async), __host_sync (sync), __host_log.
/* eslint-disable */
module.exports = String.raw`
(function () {
  'use strict';
  const g = globalThis;
  const hostCall = g.__host_call, hostSync = g.__host_sync, hostLog = g.__host_log;
  delete g.__host_call; delete g.__host_sync; delete g.__host_log;

  function call(op, args) {
    return hostCall(op, JSON.stringify(args === undefined ? null : args)).then(function (s) {
      const r = JSON.parse(s);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    });
  }
  function sync(op, args) {
    const r = JSON.parse(hostSync(op, JSON.stringify(args === undefined ? null : args)));
    if (!r.ok) throw new Error(r.error);
    return r.value;
  }

  // ---- console ----
  function fmt(v, depth) {
    if (typeof v === 'string') return depth ? JSON.stringify(v) : v;
    if (v instanceof Error) return (v.name || 'Error') + ': ' + v.message + (v.stack ? '\n' + v.stack : '');
    if (typeof v === 'function') return '[Function ' + (v.name || 'anonymous') + ']';
    if (typeof v === 'undefined') return 'undefined';
    if (typeof v === 'bigint') return v + 'n';
    if (typeof v === 'symbol') return v.toString();
    if (v && typeof v === 'object') { try { return JSON.stringify(v, null, 2); } catch (e) { return String(v); } }
    return String(v);
  }
  function logger(level) { return function () { const a = []; for (let i = 0; i < arguments.length; i++) a.push(fmt(arguments[i], 0)); hostLog(level, a.join(' ')); }; }
  g.console = { log: logger('log'), info: logger('info'), debug: logger('debug'), warn: logger('warn'), error: logger('error'), trace: logger('debug') };

  // ---- UTF-8 ----
  function utf8Encode(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) {
        const d = str.charCodeAt(i + 1);
        if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } else c = 0xfffd;
      } else if (c >= 0xd800 && c < 0xe000) c = 0xfffd;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }
  function utf8Decode(bytes) {
    let s = '', i = 0;
    while (i < bytes.length) {
      const b = bytes[i++];
      let c;
      if (b < 0x80) c = b;
      else if (b >= 0xc0 && b < 0xe0) c = ((b & 31) << 6) | (bytes[i++] & 63);
      else if (b >= 0xe0 && b < 0xf0) c = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
      else if (b >= 0xf0) c = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
      else c = 0xfffd;
      s += String.fromCodePoint(c);
    }
    return s;
  }
  // Chuỗi "byte" (mỗi ký tự 0–255) <-> Uint8Array, dùng để chuyển nhị phân qua cầu JSON.
  function bytesToBin(u8) { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return s; }
  function binToBytes(s) { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }
  function toBytes(v) {
    if (v instanceof Uint8Array) return v;
    if (v instanceof ArrayBuffer) return new Uint8Array(v);
    if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    return utf8Encode(String(v));
  }
  g.TextEncoder = class TextEncoder { get encoding() { return 'utf-8'; } encode(s) { return utf8Encode(s === undefined ? '' : String(s)); } };
  g.TextDecoder = class TextDecoder { get encoding() { return 'utf-8'; } decode(b) { return b === undefined ? '' : utf8Decode(toBytes(b)); } };
  g.btoa = function (s) { return sync('btoa', String(s)); };
  g.atob = function (s) { return sync('atob', String(s)); };

  // ---- Timers ----
  let timerId = 0; const cancelled = new Set();
  g.setTimeout = function (fn, ms) {
    const id = ++timerId; const args = Array.prototype.slice.call(arguments, 2);
    call('sleep', Math.max(0, Number(ms) || 0)).then(function () { if (!cancelled.has(id)) { cancelled.delete(id); fn.apply(null, args); } });
    return id;
  };
  g.clearTimeout = function (id) { cancelled.add(id); };
  g.setInterval = function () { throw new Error('setInterval không được hỗ trợ trong serverless function.'); };
  g.clearInterval = g.clearTimeout;
  g.queueMicrotask = function (fn) { Promise.resolve().then(fn); };

  // ---- crypto ----
  g.crypto = {
    randomUUID: function () { return sync('uuid'); },
    getRandomValues: function (arr) {
      const bin = sync('random', arr.byteLength);
      const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      for (let i = 0; i < u8.length; i++) u8[i] = bin.charCodeAt(i);
      return arr;
    },
    // Tiện ích riêng của Hostify (đồng bộ): crypto.hash('sha256', data, 'hex'|'base64')
    hash: function (alg, data, enc) { return sync('hash', { alg: alg, data: bytesToBin(toBytes(data)), enc: enc || 'hex' }); },
    hmac: function (alg, key, data, enc) { return sync('hmac', { alg: alg, key: bytesToBin(toBytes(key)), data: bytesToBin(toBytes(data)), enc: enc || 'hex' }); },
    timingSafeEqual: function (a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; },
  };

  // ---- URLSearchParams / URL ----
  function enc(s) { return encodeURIComponent(s).replace(/%20/g, '+'); }
  function dec(s) { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } }
  class URLSearchParams {
    constructor(init) {
      this._list = [];
      if (init == null) return;
      if (typeof init === 'string') {
        init.replace(/^\?/, '').split('&').forEach((p) => { if (!p) return; const i = p.indexOf('='); this._list.push(i < 0 ? [dec(p), ''] : [dec(p.slice(0, i)), dec(p.slice(i + 1))]); });
      } else if (init instanceof URLSearchParams) this._list = init._list.map((x) => x.slice());
      else if (Array.isArray(init)) init.forEach((x) => this._list.push([String(x[0]), String(x[1])]));
      else Object.keys(init).forEach((k) => this._list.push([k, String(init[k])]));
    }
    get size() { return this._list.length; }
    append(k, v) { this._list.push([String(k), String(v)]); }
    delete(k) { this._list = this._list.filter((x) => x[0] !== k); }
    get(k) { const x = this._list.find((x) => x[0] === k); return x ? x[1] : null; }
    getAll(k) { return this._list.filter((x) => x[0] === k).map((x) => x[1]); }
    has(k) { return this._list.some((x) => x[0] === k); }
    set(k, v) { const i = this._list.findIndex((x) => x[0] === k); if (i < 0) this.append(k, v); else { this._list[i][1] = String(v); this._list = this._list.filter((x, j) => j <= i || x[0] !== k); } }
    sort() { this._list.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)); }
    forEach(fn, self) { this._list.forEach((x) => fn.call(self, x[1], x[0], this)); }
    keys() { return this._list.map((x) => x[0])[Symbol.iterator](); }
    values() { return this._list.map((x) => x[1])[Symbol.iterator](); }
    entries() { return this._list.map((x) => x.slice())[Symbol.iterator](); }
    [Symbol.iterator]() { return this.entries(); }
    toString() { return this._list.map((x) => enc(x[0]) + '=' + enc(x[1])).join('&'); }
  }
  g.URLSearchParams = URLSearchParams;

  class URL {
    constructor(url, base) {
      const p = sync('url', { url: String(url), base: base === undefined ? null : String(base) });
      Object.assign(this, { _p: p });
      this._sp = new URLSearchParams(p.search);
    }
    get protocol() { return this._p.protocol; }
    get username() { return this._p.username; }
    get password() { return this._p.password; }
    get host() { return this._p.host; }
    get hostname() { return this._p.hostname; }
    get port() { return this._p.port; }
    get origin() { return this._p.origin; }
    get pathname() { return this._p.pathname; }
    set pathname(v) { this._p.pathname = (String(v).startsWith('/') ? '' : '/') + String(v); }
    get hash() { return this._p.hash; }
    set hash(v) { v = String(v); this._p.hash = v ? (v[0] === '#' ? v : '#' + v) : ''; }
    get searchParams() { return this._sp; }
    get search() { const s = this._sp.toString(); return s ? '?' + s : ''; }
    set search(v) { this._sp = new URLSearchParams(String(v)); }
    get href() {
      const auth = this._p.username ? this._p.username + (this._p.password ? ':' + this._p.password : '') + '@' : '';
      return this._p.protocol + (this._p.host || this._p.protocol === 'file:' ? '//' : '') + auth + this._p.host + this._p.pathname + this.search + this._p.hash;
    }
    toString() { return this.href; }
    toJSON() { return this.href; }
    static canParse(u, b) { try { new URL(u, b); return true; } catch (e) { return false; } }
  }
  g.URL = URL;

  // ---- Headers (dùng được cả kiểu headers.get('x') lẫn headers['x']) ----
  class Headers {
    constructor(init) {
      if (!init) return;
      if (init instanceof Headers || Array.isArray(init)) for (const [k, v] of (init instanceof Headers ? init.entries() : init)) this.append(k, v);
      else Object.keys(init).forEach((k) => this.append(k, init[k]));
    }
    append(k, v) { k = String(k).toLowerCase(); v = String(v); this[k] = this[k] !== undefined ? (k === 'set-cookie' ? this[k] + '\n' + v : this[k] + ', ' + v) : v; }
    set(k, v) { this[String(k).toLowerCase()] = String(v); }
    get(k) { const v = this[String(k).toLowerCase()]; return v === undefined ? null : v; }
    has(k) { return this[String(k).toLowerCase()] !== undefined; }
    delete(k) { delete this[String(k).toLowerCase()]; }
    getSetCookie() { const v = this['set-cookie']; return v ? v.split('\n') : []; }
    forEach(fn, self) { Object.keys(this).forEach((k) => fn.call(self, this[k], k, this)); }
    keys() { return Object.keys(this)[Symbol.iterator](); }
    values() { return Object.keys(this).map((k) => this[k])[Symbol.iterator](); }
    entries() { return Object.keys(this).map((k) => [k, this[k]])[Symbol.iterator](); }
    [Symbol.iterator]() { return this.entries(); }
  }
  g.Headers = Headers;

  // ---- Body (dùng chung cho Request / Response) ----
  function bodyInit(body, headers) {
    if (body == null) return { bin: null };
    if (typeof body === 'string') { if (!headers.has('content-type')) headers.set('content-type', 'text/plain; charset=utf-8'); return { text: body }; }
    if (body instanceof URLSearchParams) { if (!headers.has('content-type')) headers.set('content-type', 'application/x-www-form-urlencoded;charset=UTF-8'); return { text: body.toString() }; }
    if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return { bin: bytesToBin(toBytes(body)) };
    return { text: String(body) };
  }
  class Body {
    _init(b) { this._text = b.text; this._bin = b.bin; this.bodyUsed = false; }
    get body() { return this._text == null && this._bin == null ? null : {}; }
    _bytes() { return this._bin != null ? binToBytes(this._bin) : utf8Encode(this._text || ''); }
    text() { this.bodyUsed = true; return Promise.resolve(this._text != null ? this._text : this._bin != null ? utf8Decode(binToBytes(this._bin)) : ''); }
    json() { return this.text().then(JSON.parse); }
    arrayBuffer() { this.bodyUsed = true; return Promise.resolve(this._bytes().buffer); }
    bytes() { this.bodyUsed = true; return Promise.resolve(this._bytes()); }
    formData() { return this.text().then((t) => new URLSearchParams(t)); }
  }

  class Response extends Body {
    constructor(body, init) {
      super();
      init = init || {};
      this.status = init.status === undefined ? 200 : Number(init.status);
      this.statusText = init.statusText || '';
      this.headers = new Headers(init.headers);
      this._init(bodyInit(body, this.headers));
      this.url = init.url || '';
      this.redirected = false;
      this.type = 'default';
    }
    get ok() { return this.status >= 200 && this.status < 300; }
    clone() { const r = new Response(null, this); r._text = this._text; r._bin = this._bin; return r; }
    static json(data, init) { const r = new Response(JSON.stringify(data), init); r.headers.set('content-type', 'application/json; charset=utf-8'); return r; }
    static redirect(url, status) { return new Response(null, { status: status || 302, headers: { location: String(url) } }); }
    static error() { return new Response(null, { status: 500 }); }
  }
  g.Response = Response;

  class Request extends Body {
    constructor(input, init) {
      super();
      init = init || {};
      const src = input instanceof Request ? input : null;
      this.url = src ? src.url : new URL(String(input)).href;
      this.method = String(init.method || (src && src.method) || 'GET').toUpperCase();
      this.headers = new Headers(init.headers || (src && src.headers));
      this._init(init.body !== undefined ? bodyInit(init.body, this.headers) : src ? { text: src._text, bin: src._bin } : { bin: null });
    }
    clone() { return new Request(this); }
  }
  g.Request = Request;

  // ---- fetch (đi qua host: chặn IP nội bộ, giới hạn số lần / dung lượng / thời gian) ----
  g.fetch = function (input, init) {
    let req;
    try { req = input instanceof Request && !init ? input : new Request(input instanceof Request ? input.url : input, Object.assign({}, input instanceof Request ? { method: input.method, headers: input.headers } : {}, init || {})); }
    catch (e) { return Promise.reject(e); }
    const headers = []; req.headers.forEach((v, k) => headers.push([k, v]));
    return call('fetch', { url: req.url, method: req.method, headers: headers, body: req._bin != null ? req._bin : req._text != null ? bytesToBin(utf8Encode(req._text)) : null })
      .then(function (r) { const res = new Response(null, { status: r.status, statusText: r.statusText, headers: r.headers, url: r.url }); res._bin = r.body; res.redirected = r.redirected; return res; });
  };

  // ---- KV + env ----
  const kv = {
    get: function (key) { return call('kv.get', { key: String(key) }).then((v) => (v == null ? null : JSON.parse(v))); },
    set: function (key, value, opts) {
      if (value === undefined) return Promise.reject(new Error('kv.set: value không được là undefined'));
      return call('kv.set', { key: String(key), value: JSON.stringify(value), ttl: opts && opts.ttl ? Number(opts.ttl) : null }).then(() => undefined);
    },
    delete: function (key) { return call('kv.delete', { key: String(key) }); },
    list: function (opts) { return call('kv.list', { prefix: (opts && opts.prefix) || '', limit: (opts && opts.limit) || 100, cursor: (opts && opts.cursor) || '' }); },
    incr: function (key, by) { return call('kv.incr', { key: String(key), by: by === undefined ? 1 : Number(by) }); },
  };
  const env = Object.freeze(Object.assign({}, g.__env));
  delete g.__env;
  g.process = { env: env, platform: 'hostify', versions: {}, nextTick: function (fn) { const a = Array.prototype.slice.call(arguments, 1); Promise.resolve().then(() => fn.apply(null, a)); } };
  g.Hostify = Object.freeze({ kv: Object.freeze(kv), env: env });
  g.global = g; g.self = g;

  // ---- CommonJS require (chỉ file trong project) ----
  const cjsCache = Object.create(null);
  function makeRequire(from) {
    return function require(spec) {
      if (spec === 'hostify' || spec === '@hostify/kv') return g.Hostify;
      const r = sync('resolve', { from: from, spec: String(spec) });
      if (cjsCache[r.path]) return cjsCache[r.path].exports;
      const module = { exports: {}, id: r.path, filename: r.path };
      cjsCache[r.path] = module;
      if (r.json) { module.exports = JSON.parse(r.source); return module.exports; }
      const dir = r.path.split('/').slice(0, -1).join('/');
      const fn = new Function('module', 'exports', 'require', '__filename', '__dirname', r.source + '\n//# sourceURL=' + r.path);
      fn(module, module.exports, makeRequire(r.path), '/' + r.path, '/' + dir);
      return module.exports;
    };
  }
  g.__makeRequire = makeRequire;

  // ---- Gọi handler ----
  function parseCookies(h) {
    const out = {};
    (h || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = dec(p.slice(i + 1).trim()); });
    return out;
  }

  function serialize(res) {
    if (res === undefined || res === null) return { status: 204, headers: [], body: null };
    if (!(res instanceof Response)) {
      if (typeof res === 'string') {
        const r = new Response(res);
        if (/^\s*</.test(res)) r.headers.set('content-type', 'text/html; charset=utf-8');
        res = r;
      } else if (res instanceof Uint8Array || res instanceof ArrayBuffer) res = new Response(res, { headers: { 'content-type': 'application/octet-stream' } });
      else if (typeof res === 'object' && typeof res.status === 'number' && 'headers' in res && 'body' in res) res = new Response(res.body, res);
      else res = Response.json(res);
    }
    const headers = []; res.headers.forEach((v, k) => { if (k === 'set-cookie') v.split('\n').forEach((c) => headers.push([k, c])); else headers.push([k, v]); });
    return { status: res.status, headers: headers, body: res._bin != null ? res._bin : res._text != null ? res._text : null, bin: res._bin != null };
  }

  // Đối tượng res kiểu Node/Express cho handler (req, res).
  function nodeRes(done) {
    const headers = new Headers();
    const chunks = [];
    const res = {
      statusCode: 200, headersSent: false,
      status(c) { res.statusCode = Number(c); return res; },
      setHeader(k, v) { if (Array.isArray(v)) { headers.delete(k); v.forEach((x) => headers.append(k, x)); } else headers.set(k, v); return res; },
      getHeader(k) { return headers.get(k) === null ? undefined : headers.get(k); },
      removeHeader(k) { headers.delete(k); },
      appendHeader(k, v) { headers.append(k, v); return res; },
      writeHead(c, h) { res.statusCode = c; if (h) Object.keys(h).forEach((k) => res.setHeader(k, h[k])); return res; },
      write(c) { chunks.push(typeof c === 'string' ? bytesToBin(utf8Encode(c)) : bytesToBin(toBytes(c))); return true; },
      end(c) { if (c != null) res.write(c); res.headersSent = true; done(new Response(chunks.length ? binToBytes(chunks.join('')) : null, { status: res.statusCode, headers: headers })); return res; },
      send(b) {
        if (b && typeof b === 'object' && !(b instanceof Uint8Array) && !(b instanceof ArrayBuffer)) return res.json(b);
        if (typeof b === 'string' && !headers.has('content-type')) headers.set('content-type', /^\s*</.test(b) ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8');
        return res.end(b);
      },
      json(o) { headers.set('content-type', 'application/json; charset=utf-8'); return res.end(JSON.stringify(o)); },
      redirect(a, b) { const url = b === undefined ? a : b; res.statusCode = b === undefined ? 307 : a; headers.set('location', String(url)); return res.end(); },
    };
    return res;
  }

  g.__dispatch = async function (input) {
    const m = g.__entry || {};
    const method = input.method;
    let handler = m[method] || (method === 'HEAD' && m.GET) || m.default;
    if (handler && typeof handler === 'object' && typeof handler.fetch === 'function') handler = handler.fetch.bind(handler);
    if (typeof handler !== 'function') {
      const allowed = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].filter((k) => typeof m[k] === 'function');
      return JSON.stringify(serialize(allowed.length
        ? new Response('Method Not Allowed', { status: 405, headers: { allow: allowed.join(', ') } })
        : new Response('Function chưa export handler (export default hoặc export function GET/POST…).', { status: 500 })));
    }
    const headers = new Headers(input.headers);
    const url = new URL(input.url);
    const query = {};
    url.searchParams.forEach((v, k) => { query[k] = query[k] === undefined ? v : [].concat(query[k], v); });
    const cookies = parseCookies(headers.get('cookie'));
    const ctx = { params: input.params, waitUntil: function (p) { g.__waiting.push(Promise.resolve(p).catch((e) => console.error(e))); } };
    g.__waiting = [];

    let result;
    if (handler.length >= 2) {
      // Kiểu Vercel/Express: (req, res)
      const ct = headers.get('content-type') || '';
      let body = input.body == null ? undefined : input.bin ? binToBytes(input.body) : input.body;
      if (typeof body === 'string' && /application\/json/i.test(ct)) { try { body = JSON.parse(body); } catch (e) { body = undefined; } }
      else if (typeof body === 'string' && /x-www-form-urlencoded/i.test(ct)) { const o = {}; new URLSearchParams(body).forEach((v, k) => { o[k] = v; }); body = o; }
      const req = { method: method, url: url.pathname + url.search, headers: headers, query: Object.assign({}, query, input.params), params: input.params, cookies: cookies, body: body };
      result = await new Promise(function (resolve, reject) {
        const res = nodeRes(resolve);
        Promise.resolve().then(() => handler(req, res)).then(function (r) { if (r instanceof Response) resolve(r); }, reject);
      });
    } else {
      const req = new Request(url.href, { method: method, headers: headers });
      req._text = input.bin ? null : input.body; req._bin = input.bin ? input.body : null;
      req.params = input.params; req.query = query; req.cookies = cookies;
      Object.defineProperty(req, 'nextUrl', { value: url });
      result = await handler(req, ctx);
    }
    await Promise.all(g.__waiting);
    return JSON.stringify(serialize(result));
  };
})();
`;
