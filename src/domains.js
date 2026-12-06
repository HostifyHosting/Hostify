'use strict';
// Domain gốc cho project (vd hostify.ccwu.cc, onlinehost.cc.cd) và domain riêng của người dùng.
const dns = require('dns').promises;
const crypto = require('crypto');
const config = require('./config');
const { get, all, run } = require('./db');
const { HttpError } = require('./validate');

const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;
const clean = (d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '').replace(/^\.+|\.+$/g, '');

// Domain mặc định luôn có; domain thêm qua PROJECTS_DOMAINS được ghi vào DB lần đầu.
const now = Date.now();
for (const d of [config.projectsDomain, ...config.extraDomains]) {
  if (d) run('INSERT OR IGNORE INTO domains (name, created_at) VALUES (?, ?)', d, now);
}

let cached = null;
function list() {
  if (!cached) {
    const rows = all('SELECT name FROM domains ORDER BY created_at, name').map((r) => r.name);
    // Mặc định đứng đầu, domain dài xếp trước khi so khớp hậu tố.
    cached = [config.projectsDomain, ...rows.filter((d) => d !== config.projectsDomain)];
  }
  return cached;
}
const isDefault = (d) => d === config.projectsDomain;
const effective = (project) => (project && project.domain && list().includes(project.domain) ? project.domain : config.projectsDomain);

function add(name) {
  const d = clean(name);
  if (!DOMAIN_RE.test(d) && d !== 'localhost') throw new HttpError(400, 'Domain không hợp lệ.', 'domain');
  if (list().includes(d)) throw new HttpError(409, 'Domain này đã có.', 'domain');
  run('INSERT INTO domains (name, created_at) VALUES (?, ?)', d, Date.now());
  cached = null;
  return d;
}

function remove(name) {
  const d = clean(name);
  if (isDefault(d)) throw new HttpError(400, 'Không xoá được domain mặc định (đặt trong PROJECTS_DOMAIN).');
  // Project đang dùng domain này chuyển về domain mặc định.
  run('UPDATE projects SET domain = NULL WHERE domain = ?', d);
  run('DELETE FROM domains WHERE name = ?', d);
  cached = null;
}

/** Host thuộc domain gốc nào? Trả { domain, label } hoặc null. */
function matchPlatformHost(host) {
  for (const d of [...list()].sort((a, b) => b.length - a.length)) {
    if (host.endsWith('.' + d)) return { domain: d, label: host.slice(0, -(d.length + 1)) };
  }
  return null;
}
const isPlatformApex = (host) => list().includes(host);

// ---- Domain riêng (vd www.ten-ban.com) ----
const VERIFY_PREFIX = '_hostify';
function mainHost() {
  try { return config.publicOrigin ? new URL(config.publicOrigin).hostname : ''; } catch { return ''; }
}

function validateCustom(host) {
  const h = clean(host);
  if (!DOMAIN_RE.test(h)) throw new HttpError(400, 'Domain không hợp lệ, ví dụ: www.ten-ban.com', 'host');
  const main = mainHost();
  if (h === main || (main && h.endsWith('.' + main))) throw new HttpError(400, 'Không dùng được domain của chính Hostify.', 'host');
  if (isPlatformApex(h) || matchPlatformHost(h)) throw new HttpError(400, 'Domain này thuộc Hostify, hãy đổi subdomain trong mục Domain.', 'host');
  return h;
}

function customOf(projectId) {
  return all('SELECT host, token, verified_at, created_at FROM custom_domains WHERE project_id = ? ORDER BY created_at', projectId)
    .map((r) => ({ host: r.host, verified: Boolean(r.verified_at), txtName: `${VERIFY_PREFIX}.${r.host}`, txtValue: r.token, createdAt: r.created_at }));
}

function addCustom(projectId, host) {
  const h = validateCustom(host);
  const owner = get('SELECT project_id FROM custom_domains WHERE host = ?', h);
  if (owner) throw new HttpError(409, owner.project_id === projectId ? 'Project đã có domain này.' : 'Domain này đã được project khác dùng.', 'host');
  if (get('SELECT COUNT(*) AS n FROM custom_domains WHERE project_id = ?', projectId).n >= 20) throw new HttpError(400, 'Tối đa 20 domain riêng mỗi project.');
  run('INSERT INTO custom_domains (host, project_id, token, created_at) VALUES (?,?,?,?)', h, projectId, 'hostify-verify=' + crypto.randomBytes(12).toString('hex'), Date.now());
  return h;
}

/** Kiểm tra bản ghi TXT _hostify.<host>; đúng thì đánh dấu đã xác minh. */
async function verifyCustom(projectId, host) {
  const row = get('SELECT * FROM custom_domains WHERE host = ? AND project_id = ?', clean(host), projectId);
  if (!row) throw new HttpError(404, 'Không có domain này.');
  let records = [];
  try { records = (await dns.resolveTxt(`${VERIFY_PREFIX}.${row.host}`)).map((r) => r.join('')); } catch { records = []; }
  if (!records.includes(row.token)) {
    throw new HttpError(400, `Chưa thấy bản ghi TXT ${VERIFY_PREFIX}.${row.host} = ${row.token}. DNS có thể mất vài phút để cập nhật.`);
  }
  run('UPDATE custom_domains SET verified_at = ? WHERE host = ?', Date.now(), row.host);
  return true;
}

function removeCustom(projectId, host) {
  run('DELETE FROM custom_domains WHERE host = ? AND project_id = ?', clean(host), projectId);
}

/** Project nào đang dùng domain riêng này (đã xác minh)? */
function projectForCustomHost(host) {
  const r = get('SELECT project_id FROM custom_domains WHERE host = ? AND verified_at IS NOT NULL', host);
  return r ? r.project_id : null;
}

module.exports = {
  list, isDefault, effective, add, remove, matchPlatformHost, isPlatformApex,
  customOf, addCustom, verifyCustom, removeCustom, projectForCustomHost, clean,
};
