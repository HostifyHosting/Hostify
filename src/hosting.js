'use strict';
// Phục vụ project theo subdomain: <slug>.<domain gốc> (production), <slug>--<id8>.<domain gốc> (preview)
// và domain riêng đã xác minh của người dùng.
// Thứ tự: redirects → /api/* (serverless function) → rewrites → file tĩnh → SPA / 404.html.
const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('./config');
const { get, all, run, decrypt } = require('./db');
const { deploymentPath, projectUrl } = require('./projects');
const domains = require('./domains');
const routing = require('./deploy/routing');
const { invoke } = require('./functions/runtime');
const { clientIp, createLimiter } = require('./ip');

const fnLimiter = createLimiter({ limit: config.fnRatePerMinute, windowMs: 60 * 1000 });
let runningTotal = 0;
const runningByProject = new Map();

const normHost = (h) => String(h || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');

/** Tách slug (+ tiền tố deployment) từ Host header; null nếu không phải domain project. */
function parseHost(hostHeader) {
  const host = normHost(hostHeader);
  const m = domains.matchPlatformHost(host);
  if (!m) return null;
  const label = m.label;
  if (!label || label.includes('.') || !/^[a-z0-9-]+$/.test(label)) return null;
  const i = label.indexOf('--');
  return i < 0 ? { slug: label, prefix: null, domain: m.domain } : { slug: label.slice(0, i), prefix: label.slice(i + 2), domain: m.domain };
}

// Cache cấu hình đã parse theo deployment.
const depCache = new Map();
function loadDeployment(id) {
  let d = depCache.get(id);
  if (d) return d;
  const row = get("SELECT id, project_id, functions, config FROM deployments WHERE id = ? AND state = 'ready'", id);
  if (!row) return null;
  const cfg = JSON.parse(row.config || '{}');
  const compiled = (list) => (list || []).map((r) => ({ ...r, ...routing.compile(r.source) }));
  d = {
    id: row.id,
    dir: deploymentPath(row.id),
    fns: JSON.parse(row.functions || '[]'),
    cfg,
    redirects: compiled(cfg.redirects),
    rewrites: compiled(cfg.rewrites),
    headerRules: compiled(cfg.headers),
  };
  d.staticRoot = cfg.outputDirectory ? path.join(d.dir, cfg.outputDirectory) : d.dir;
  if (depCache.size > 200) depCache.delete(depCache.keys().next().value);
  depCache.set(id, d);
  return d;
}

function page(res, status, title, text) {
  res.status(status).set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }).send(`<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${title}</title>
<style>:root{color-scheme:light dark;--bg:#fafafa;--fg:#18181b;--mut:#52525b;--card:#fff;--bd:#e4e4e7}@media(prefers-color-scheme:dark){:root{--bg:#09090b;--fg:#fafafa;--mut:#a1a1aa;--card:#18181b;--bd:#27272a}}
body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 Inter,system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--fg)}
main{max-width:28rem;margin:1.5rem;padding:2rem;border:1px solid var(--bd);border-radius:12px;background:var(--card)}
h1{margin:0 0 .5rem;font-size:1.25rem}p{margin:0;color:var(--mut)}small{display:block;margin-top:1.5rem;color:var(--mut)}a{color:inherit}</style></head>
<body><main><h1>${title}</h1><p>${text}</p><small>Được host bởi <a href="${config.publicOrigin || '/'}">Hostify</a></small></main></body></html>`);
}

function safeDecode(p) {
  try { return decodeURIComponent(p); } catch { return null; }
}

/** Tìm file tĩnh; trả về đường dẫn tuyệt đối hoặc null. */
function findStatic(d, pathname) {
  const rel = pathname.replace(/^\/+/, '');
  const segs = rel.split('/').filter(Boolean);
  if (segs.some((s) => s.startsWith('.') || s === '..')) return null;
  if (!d.cfg.outputDirectory && (segs[0] === 'api' || ['hostify.json', 'vercel.json'].includes(segs[0]))) return null;
  const base = path.join(d.staticRoot, ...segs);
  if (base !== d.staticRoot && !base.startsWith(d.staticRoot + path.sep)) return null;
  const tries = rel === '' || rel.endsWith('/') ? [path.join(base, 'index.html')] : [base, base + '.html', path.join(base, 'index.html')];
  for (const t of tries) {
    try {
      const st = fs.lstatSync(t);
      if (st.isFile()) return t;
    } catch { /* tiếp */ }
  }
  return null;
}

function applyHeaderRules(d, pathname, res) {
  for (const h of d.headerRules) if (h.re.test(pathname)) for (const x of h.headers) res.setHeader(x.key, x.value);
}

function sendStatic(req, res, d, file, status = 200) {
  const isHtml = file.endsWith('.html');
  res.status(status);
  res.sendFile(file, {
    dotfiles: 'allow', // đã lọc ở findStatic; thư mục data/ có thể nằm dưới thư mục ẩn
    lastModified: true,
    etag: status === 200,
    headers: { 'Cache-Control': isHtml ? 'public, max-age=0, must-revalidate' : 'public, max-age=3600' },
  }, (err) => { if (err && !res.headersSent) page(res, 404, 'Không tìm thấy', 'Trang này không tồn tại.'); });
}

const TEXTUAL = /^(text\/|application\/(json|xml|javascript|x-www-form-urlencoded|graphql|ld\+json)|[^;]*\+json|[^;]*\+xml)/i;
const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'content-length', 'proxy-authenticate', 'trailer', 'te']);

async function runFunction(req, res, project, d, match) {
  const ip = clientIp(req);
  const depth = Number(req.get('x-hostify-depth') || 0);
  if (depth >= 3) return res.status(508).type('text').send('Function gọi lòng vòng quá nhiều tầng.');
  const wait = fnLimiter.hit(project.id + '|' + ip);
  if (wait) return res.status(429).set('Retry-After', String(wait)).type('text').send('Quá nhiều yêu cầu, thử lại sau.');
  const mine = runningByProject.get(project.id) || 0;
  if (runningTotal >= config.fnConcurrency || mine >= config.fnPerProjectConcurrency) {
    return res.status(503).set('Retry-After', '2').type('text').send('Máy chủ đang bận, thử lại sau giây lát.');
  }
  runningTotal++;
  runningByProject.set(project.id, mine + 1);
  const started = Date.now();
  let result;
  try {
    const ct = req.get('content-type') || '';
    const hasBody = Buffer.isBuffer(req.body) && req.body.length > 0;
    const bin = hasBody && !TEXTUAL.test(ct);
    const headers = [];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const k = req.rawHeaders[i].toLowerCase();
      if (!HOP.has(k) && !k.startsWith('cf-') && k !== 'x-forwarded-for' && k !== 'x-real-ip') headers.push([k, req.rawHeaders[i + 1]]);
    }
    headers.push(['x-forwarded-for', ip], ['x-real-ip', ip]);
    const env = { HOSTIFY: '1', HOSTIFY_URL: projectUrl(project), HOSTIFY_PROJECT: project.slug, HOSTIFY_DEPLOYMENT_ID: d.id };
    for (const row of all('SELECT key, value FROM env_vars WHERE project_id = ?', project.id)) {
      try { env[row.key] = decrypt(row.value); } catch { /* khoá đổi */ }
    }
    const proto = config.projectsScheme || req.protocol;
    const timeoutMs = Math.min(d.cfg.maxDuration ? d.cfg.maxDuration * 1000 : config.fnTimeoutMs, config.fnMaxTimeoutMs);
    result = await invoke({
      root: d.dir,
      file: match.fn.file,
      params: match.params,
      projectId: project.id,
      env,
      depth,
      timeoutMs,
      request: {
        method: req.method,
        url: `${proto}://${req.get('host')}${req.originalUrl}`,
        headers,
        body: hasBody ? req.body.toString(bin ? 'latin1' : 'utf8') : null,
        bin,
      },
    });
  } finally {
    runningTotal--;
    const n = (runningByProject.get(project.id) || 1) - 1;
    if (n) runningByProject.set(project.id, n); else runningByProject.delete(project.id);
  }

  run(
    'INSERT INTO fn_logs (project_id, deployment_id, ts, method, path, status, duration_ms, output) VALUES (?,?,?,?,?,?,?,?)',
    project.id, d.id, started, req.method, req.originalUrl.slice(0, 500), result.status, result.duration, result.logs.join('\n').slice(0, 64 * 1024),
  );
  if (Math.random() < 0.05) {
    run('DELETE FROM fn_logs WHERE project_id = ? AND id <= (SELECT id FROM fn_logs WHERE project_id = ? ORDER BY id DESC LIMIT 1 OFFSET 1000)', project.id, project.id);
  }

  if (result.error) {
    return res.status(result.status).type('text').set('Cache-Control', 'no-store').send(result.status === 504 ? 'FUNCTION_TIMEOUT: ' + result.error : 'FUNCTION_ERROR: Function gặp lỗi. Xem log trong dashboard Hostify.');
  }
  let status = Number(result.status);
  if (!Number.isInteger(status) || status < 200 || status > 599) status = 500;
  res.status(status);
  for (const [k, v] of result.headers) {
    const key = String(k).toLowerCase();
    if (HOP.has(key) || !/^[a-z0-9!#$%&'*+.^_`|~-]+$/.test(key)) continue;
    const val = String(v).replace(/[\r\n]/g, ' ');
    // Cookie chỉ được đặt cho đúng subdomain của project (không cho Domain=… để tránh ảnh hưởng project khác).
    if (key === 'set-cookie') res.append('Set-Cookie', val.replace(/;\s*domain=[^;]*/gi, ''));
    else res.setHeader(k, val);
  }
  if (!res.get('Cache-Control')) res.set('Cache-Control', 'no-store');
  if (req.method === 'HEAD' || status === 204 || status === 304) return res.end();
  res.end(result.body || '');
}

const rawBody = express.raw({ type: () => true, limit: config.fnBodyBytes });

/** Middleware: xử lý request nếu Host là domain project, ngược lại next(). */
function hosting(req, res, next) {
  let h = parseHost(req.get('host'));
  let project;
  if (h) {
    project = get('SELECT * FROM projects WHERE slug = ?', h.slug);
  } else {
    // Domain riêng của người dùng (đã xác minh) → bản production.
    const host = normHost(req.get('host'));
    const pid = host && domains.projectForCustomHost(host);
    if (!pid) return next();
    project = get('SELECT * FROM projects WHERE id = ?', pid);
    h = { slug: project && project.slug, prefix: null, custom: true };
  }
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Hostify': 'project' });
  res.removeHeader('X-Powered-By');

  if (!project) return page(res, 404, 'Không có project này', `Chưa có project nào tên “${h.slug}”.`);
  if (project.disabled) return page(res, 451, 'Project đã bị tạm khoá', 'Project này đã bị quản trị viên tạm khoá.');
  // Project chọn domain gốc khác → chuyển về đúng domain (giữ đường dẫn).
  if (!h.custom && h.domain !== domains.effective(project)) {
    const label = h.prefix ? `${project.slug}--${h.prefix}` : project.slug;
    const port = config.projectsPort ? ':' + config.projectsPort : '';
    return res.redirect(308, `${config.projectsScheme}://${label}.${domains.effective(project)}${port}${req.originalUrl}`);
  }

  let depId = project.production_id;
  if (h.prefix !== null) {
    if (!/^[a-z0-9]{8}$/.test(h.prefix)) return page(res, 404, 'Không tìm thấy bản deploy', 'Địa chỉ bản xem trước không hợp lệ.');
    const row = get("SELECT id FROM deployments WHERE project_id = ? AND substr(id, 1, 8) = ? AND state = 'ready'", project.id, h.prefix);
    if (!row) return page(res, 404, 'Không tìm thấy bản deploy', 'Bản deploy này không còn tồn tại.');
    depId = row.id;
    res.set('X-Robots-Tag', 'noindex');
  }
  const d = depId && loadDeployment(depId);
  if (!d) return page(res, 404, 'Chưa có bản deploy', 'Project này chưa được deploy lần nào.');

  const rawPath = req.path;
  let pathname = safeDecode(rawPath);
  if (pathname === null || pathname.includes('\0')) return page(res, 400, 'Đường dẫn không hợp lệ', 'Không đọc được đường dẫn này.');

  // 1. redirects
  for (const r of d.redirects) {
    const m = r.re.exec(pathname);
    if (m) {
      const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      let dest = routing.substitute(r.destination, r.names, m);
      if (!dest.includes('?')) dest += qs;
      return res.redirect(r.permanent ? 308 : 307, dest);
    }
  }
  applyHeaderRules(d, pathname, res);

  const tryFunction = (p) => {
    if (!(p === '/api' || p.startsWith('/api/'))) return false;
    const match = routing.matchFunction(d.fns, p);
    if (!match) return false;
    rawBody(req, res, (err) => {
      if (err) return res.status(err.status || 400).type('text').send(err.type === 'entity.too.large' ? `Body quá lớn (tối đa ${Math.round(config.fnBodyBytes / 1048576)} MB).` : 'Body không hợp lệ.');
      runFunction(req, res, project, d, match).catch((e) => { console.error('[functions]', e); if (!res.headersSent) res.status(500).type('text').send('FUNCTION_ERROR'); });
    });
    return true;
  };

  // 2. serverless function
  if (tryFunction(pathname)) return;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (pathname.startsWith('/api')) return res.status(404).json({ error: 'Không có function cho đường dẫn này.' });
    return res.status(405).set('Allow', 'GET, HEAD').type('text').send('Method Not Allowed');
  }

  // 3. .html → URL gọn
  if (d.cfg.cleanUrls && /\.html$/.test(pathname) && !pathname.endsWith('/index.html') && findStatic(d, pathname)) {
    return res.redirect(308, pathname.replace(/\.html$/, '') + (req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : ''));
  }

  // 4. file tĩnh
  let file = findStatic(d, pathname);
  if (!file) {
    // 5. rewrites
    for (const r of d.rewrites) {
      const m = r.re.exec(pathname);
      if (m) {
        const dest = routing.substitute(r.destination, r.names, m).split('?')[0];
        if (tryFunction(dest)) return;
        file = findStatic(d, dest);
        if (file) break;
      }
    }
  }
  if (file) return sendStatic(req, res, d, file);

  if (pathname.startsWith('/api/') || pathname === '/api') return res.status(404).json({ error: 'Không có function cho đường dẫn này.' });
  // 6. SPA fallback cho request trang (không phải file có đuôi)
  if (d.cfg.spa && !path.extname(pathname) && (req.get('accept') || '').includes('text/html')) {
    const spa = findStatic(d, '/' + d.cfg.spa);
    if (spa) return sendStatic(req, res, d, spa);
  }
  const custom = findStatic(d, '/404.html');
  if (custom) return sendStatic(req, res, d, custom, 404);
  return page(res, 404, 'Không tìm thấy', 'Trang này không tồn tại trong project.');
}

module.exports = { hosting, parseHost };
