'use strict';
// Đọc hostify.json (tương thích một phần vercel.json) và dò route cho serverless function.
const { HttpError } = require('../validate');

const str = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Biên dịch pattern kiểu "/blog/:slug", "/docs/:path*", "/(.*)" thành RegExp. */
function compile(pattern) {
  const p = str(pattern);
  if (!p.startsWith('/')) throw new HttpError(400, `Đường dẫn "${p}" trong cấu hình phải bắt đầu bằng "/".`);
  let re = '';
  const names = [];
  for (let i = 0; i < p.length;) {
    const rest = p.slice(i);
    let m;
    if ((m = rest.match(/^:([A-Za-z_][A-Za-z0-9_]*)([*+?])?/))) {
      names.push(m[1]);
      re += m[2] === '*' ? '(.*)' : m[2] === '+' ? '(.+)' : m[2] === '?' ? '([^/]*)' : '([^/]+)';
      i += m[0].length;
    } else if (rest.startsWith('(.*)')) { names.push(String(names.length + 1)); re += '(.*)'; i += 4; }
    else { re += p[i].replace(/[.+*?^${}()|[\]\\]/g, '\\$&'); i++; }
  }
  return { re: new RegExp('^' + re + '/?$'), names };
}

function substitute(dest, names, match) {
  let out = dest;
  names.forEach((n, i) => {
    const v = match[i + 1] || '';
    out = out.split(':' + n + '*').join(v).split(':' + n).join(v).split('$' + (i + 1)).join(v);
  });
  return out;
}

function normalizeConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { cleanUrls: true };
  const cfg = {};
  const out = str(raw.outputDirectory || raw.publicDirectory, 200).replace(/^\.?\/+|\/+$/g, '');
  if (out) {
    if (out.split('/').some((s) => s === '..')) throw new HttpError(400, 'outputDirectory không hợp lệ.');
    cfg.outputDirectory = out;
  }
  // Lệnh build/cài đặt (giống Vercel). Chuỗi rỗng hoặc false = bỏ qua bước đó.
  for (const k of ['buildCommand', 'installCommand']) {
    if (raw[k] === false || raw[k] === null || raw[k] === '') cfg[k] = '';
    else if (typeof raw[k] === 'string') cfg[k] = str(raw[k], 500).replace(/[\r\n]+/g, ' ').trim();
  }
  cfg.cleanUrls = raw.cleanUrls !== false;
  if (raw.trailingSlash === true || raw.trailingSlash === false) cfg.trailingSlash = raw.trailingSlash;
  if (raw.spa === true) cfg.spa = 'index.html';
  else if (typeof raw.spa === 'string') cfg.spa = str(raw.spa, 200).replace(/^\/+/, '');

  const list = (v, n = 100) => (Array.isArray(v) ? v.slice(0, n) : []);
  cfg.redirects = list(raw.redirects).filter((r) => r && r.source && r.destination).map((r) => {
    compile(r.source);
    return { source: str(r.source), destination: str(r.destination, 2000), permanent: r.permanent !== false && r.statusCode !== 302 && r.statusCode !== 307 };
  });
  cfg.rewrites = list(raw.rewrites).filter((r) => r && r.source && r.destination).map((r) => {
    compile(r.source);
    const dest = str(r.destination, 2000);
    if (!dest.startsWith('/')) throw new HttpError(400, 'rewrites chỉ hỗ trợ đích nội bộ (bắt đầu bằng "/").');
    return { source: str(r.source), destination: dest };
  });
  // Một rewrite "/(.*)" → "/index.html" kiểu Vercel nghĩa là SPA.
  cfg.headers = list(raw.headers).filter((h) => h && h.source && Array.isArray(h.headers)).map((h) => {
    compile(h.source);
    return {
      source: str(h.source),
      headers: h.headers.slice(0, 30)
        .filter((x) => x && /^[A-Za-z0-9-]{1,100}$/.test(String(x.key)) && typeof x.value === 'string')
        .filter((x) => !/^(set-cookie|content-length|transfer-encoding|connection)$/i.test(x.key))
        .map((x) => ({ key: x.key, value: x.value.slice(0, 2000).replace(/[\r\n]/g, ' ') })),
    };
  });
  const fnCfg = raw.functions && typeof raw.functions === 'object' ? raw.functions : {};
  const md = Number(raw.maxDuration || fnCfg.maxDuration || (fnCfg['api/**'] && fnCfg['api/**'].maxDuration));
  if (md > 0) cfg.maxDuration = md;
  return cfg;
}

/** Từ danh sách file, dựng route cho mọi file trong api/ (bỏ file/thư mục bắt đầu bằng "_"). */
function discoverFunctions(paths) {
  const fns = [];
  for (const file of paths) {
    if (!file.startsWith('api/') || !/\.(m?js|cjs)$/.test(file)) continue;
    const segs = file.slice(0, file.lastIndexOf('.')).split('/');
    if (segs.some((s) => s.startsWith('_') || s.startsWith('.')) || file.includes('/node_modules/')) continue;
    if (segs[segs.length - 1] === 'index') segs.pop();
    const params = [];
    let re = '';
    let score = 0;
    for (const s of segs) {
      let m;
      if ((m = s.match(/^\[\.\.\.([A-Za-z_][A-Za-z0-9_]*)\]$/))) { params.push(m[1]); re += '/(.+)'; score += 1; }
      else if ((m = s.match(/^\[([A-Za-z_][A-Za-z0-9_]*)\]$/))) { params.push(m[1]); re += '/([^/]+)'; score += 10; }
      else { re += '/' + s.replace(/[.+*?^${}()|[\]\\]/g, '\\$&'); score += 100; }
    }
    const route = '/' + segs.map((s) => s.replace(/^\[\.\.\.(.+)\]$/, ':$1*').replace(/^\[(.+)\]$/, ':$1')).join('/');
    fns.push({ file, route, pattern: '^' + re + '/?$', params, score: score * 100 + segs.length });
  }
  // Route tĩnh ưu tiên hơn route động; trùng route thì giữ file đầu tiên.
  const seen = new Set();
  return fns.sort((a, b) => b.score - a.score).filter((f) => (seen.has(f.route) ? false : seen.add(f.route)));
}

function matchFunction(fns, pathname) {
  for (const f of fns) {
    const m = new RegExp(f.pattern).exec(pathname);
    if (m) {
      const params = {};
      f.params.forEach((n, i) => { params[n] = decodeSafe(m[i + 1]); });
      return { fn: f, params };
    }
  }
  return null;
}

function decodeSafe(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

module.exports = { compile, substitute, normalizeConfig, discoverFunctions, matchFunction };
