'use strict';
// Mô hình project: tạo, tra cứu, xoá (kèm file đã deploy).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');
const { get, all, run, newId } = require('./db');
const { HttpError } = require('./validate');
const domains = require('./domains');

const RESERVED = new Set([
  'www', 'api', 'app', 'admin', 'dashboard', 'mail', 'smtp', 'ftp', 'static', 'cdn', 'assets', 'play', 'status',
  'docs', 'help', 'support', 'hostify', 'login', 'signup', 'auth', 'account', 'billing', 'blog', 'dev', 'test',
  'staging', 'ns1', 'ns2', 'root', 'system', 'security', 'abuse', 'report', 'internal', 'localhost', 's',
]);

function validateSlug(slug) {
  const s = String(slug || '').trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(s)) {
    throw new HttpError(400, 'Tên project dài 3–40 ký tự, chỉ gồm a–z, 0–9 và dấu gạch ngang, không bắt đầu/kết thúc bằng gạch.', 'slug');
  }
  if (s.includes('--')) throw new HttpError(400, 'Tên project không được chứa hai dấu gạch liền nhau.', 'slug');
  if (RESERVED.has(s)) throw new HttpError(400, 'Tên này đã được hệ thống giữ lại.', 'slug');
  return s;
}

/**
 * Nhận "owner/repo", link github.com, hoặc link tới thư mục con
 * (https://github.com/owner/repo/tree/<nhánh>/<thư mục>).
 * Trả về { repo, branch?, rootDir? }.
 */
function parseRepoUrl(input) {
  let s = String(input || '').trim();
  if (!s) return { repo: '' };
  s = s.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const parts = s.split('/');
  const out = {};
  // owner/repo/tree|blob/<nhánh>/<đường dẫn…>
  if (parts.length >= 4 && (parts[2] === 'tree' || parts[2] === 'blob')) {
    out.branch = decodeURIComponent(parts[3]);
    let dir = parts.slice(4).map(decodeURIComponent).join('/');
    if (parts[2] === 'blob') dir = dir.split('/').slice(0, -1).join('/'); // link tới file → lấy thư mục chứa file
    if (dir) out.rootDir = dir;
  } else if (parts.length > 2) {
    throw new HttpError(400, 'Link GitHub chưa đúng. Dùng owner/repo hoặc link tới repo / thư mục (…/tree/nhánh/thư-mục).', 'repo');
  }
  const owner = parts[0];
  const name = (parts[1] || '').replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(name)) {
    throw new HttpError(400, 'Repo GitHub phải có dạng owner/tên-repo hoặc link github.com.', 'repo');
  }
  out.repo = `${owner}/${name}`;
  return out;
}
const parseRepo = (input) => parseRepoUrl(input).repo;

function validateBranch(b) {
  const s = String(b || 'main').trim();
  if (!/^[A-Za-z0-9._\/-]{1,200}$/.test(s) || s.includes('..')) throw new HttpError(400, 'Tên nhánh không hợp lệ.', 'branch');
  return s;
}

function validateRootDir(d) {
  const s = String(d || '').trim().replace(/^\/+|\/+$/g, '');
  if (!s) return '';
  if (!/^[A-Za-z0-9._\/-]{1,200}$/.test(s) || s.split('/').some((x) => x === '..' || x === '.')) {
    throw new HttpError(400, 'Thư mục gốc không hợp lệ.', 'rootDir');
  }
  return s;
}

const deploymentsDir = path.join(config.dataRoot, 'deployments');
const deploymentPath = (id) => path.join(deploymentsDir, id);

/** Link của project. `project` là hàng trong bảng projects (hoặc slug, dùng domain mặc định). */
function projectUrl(project, deployId) {
  const slug = typeof project === 'string' ? project : project.slug;
  const domain = typeof project === 'string' ? config.projectsDomain : domains.effective(project);
  const host = deployId ? `${slug}--${deployId.slice(0, 8)}` : slug;
  const port = config.projectsPort ? ':' + config.projectsPort : '';
  return `${config.projectsScheme}://${host}.${domain}${port}`;
}

function validateDomain(d) {
  const name = domains.clean(d);
  if (!name) return null;
  if (!domains.list().includes(name)) throw new HttpError(400, 'Domain không có trong danh sách.', 'domain');
  return domains.isDefault(name) ? null : name;
}

/** Đổi tên (subdomain) và/hoặc domain gốc của project. */
function rename(project, { slug, domain }) {
  const s = slug !== undefined ? validateSlug(slug) : project.slug;
  const d = domain !== undefined ? validateDomain(domain) : project.domain;
  if (s !== project.slug && get('SELECT 1 FROM projects WHERE slug = ? AND id != ?', s, project.id)) throw new HttpError(409, 'Tên này đã có người dùng.', 'slug');
  run('UPDATE projects SET slug = ?, domain = ?, updated_at = ? WHERE id = ?', s, d, Date.now(), project.id);
  return get('SELECT * FROM projects WHERE id = ?', project.id);
}

function create(userId, { slug, repo, branch, rootDir, domain }) {
  const s = validateSlug(slug);
  const count = get('SELECT COUNT(*) AS n FROM projects WHERE user_id = ?', userId).n;
  if (count >= config.maxProjectsPerUser) throw new HttpError(403, `Mỗi tài khoản có tối đa ${config.maxProjectsPerUser} project.`);
  if (get('SELECT 1 FROM projects WHERE slug = ?', s)) throw new HttpError(409, 'Tên project đã có người dùng.', 'slug');
  const parsed = parseRepoUrl(repo);
  // Link .../tree/<nhánh>/<thư mục> thì lấy nhánh + thư mục từ link.
  if (parsed.branch) branch = parsed.branch;
  if (parsed.rootDir) rootDir = parsed.rootDir;
  const id = newId(12);
  const now = Date.now();
  run(
    `INSERT INTO projects (id, user_id, slug, repo, branch, root_dir, webhook_secret, deploy_hook, created_at, updated_at, domain)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    id, userId, s, parsed.repo, validateBranch(branch), validateRootDir(rootDir),
    crypto.randomBytes(24).toString('hex'), crypto.randomBytes(18).toString('base64url'), now, now, validateDomain(domain),
  );
  return get('SELECT * FROM projects WHERE id = ?', id);
}

function bySlugForUser(slug, user) {
  const p = get('SELECT * FROM projects WHERE slug = ?', String(slug || '').toLowerCase());
  if (!p || (p.user_id !== user.id && !require('./auth').isAdmin(user))) throw new HttpError(404, 'Không tìm thấy project.');
  return p;
}

function removeFiles(projectId) {
  for (const d of all('SELECT id FROM deployments WHERE project_id = ?', projectId)) {
    fs.rmSync(deploymentPath(d.id), { recursive: true, force: true });
  }
}

function remove(projectId) {
  removeFiles(projectId);
  run('DELETE FROM projects WHERE id = ?', projectId);
}

function deleteAllOfUser(userId) {
  for (const p of all('SELECT id FROM projects WHERE user_id = ?', userId)) remove(p.id);
}

function publicProject(p, { full = false } = {}) {
  const prod = p.production_id ? get('SELECT id, commit_sha, commit_message, source, ready_at FROM deployments WHERE id = ?', p.production_id) : null;
  const latest = get('SELECT id, state, created_at FROM deployments WHERE project_id = ? ORDER BY created_at DESC LIMIT 1', p.id);
  const out = {
    id: p.id,
    slug: p.slug,
    url: projectUrl(p),
    domain: domains.effective(p),
    repo: p.repo,
    branch: p.branch,
    rootDir: p.root_dir,
    autoDeploy: Boolean(p.auto_deploy),
    disabled: Boolean(p.disabled),
    disabledReason: p.disabled_reason,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    production: prod ? { id: prod.id, commit: prod.commit_sha, message: prod.commit_message, source: prod.source, readyAt: prod.ready_at } : null,
    latest: latest ? { id: latest.id, state: latest.state, createdAt: latest.created_at } : null,
  };
  if (full) {
    out.customDomains = domains.customOf(p.id);
    out.deployHook = p.deploy_hook;
    out.webhookSecret = p.webhook_secret;
  }
  return out;
}

module.exports = {
  validateSlug, parseRepo, parseRepoUrl, validateBranch, validateRootDir, create, bySlugForUser, remove, deleteAllOfUser,
  publicProject, projectUrl, deploymentPath, deploymentsDir, rename, validateDomain,
};
