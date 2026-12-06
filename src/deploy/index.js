'use strict';
// Tạo deployment: lấy mã nguồn (GitHub / upload) → giải nén → đọc hostify.json → ghi ra đĩa
// → dò serverless function trong api/ → kiểm tra cú pháp → đưa lên production.
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { get, all, run, newId, decrypt } = require('../db');
const { HttpError } = require('../validate');
const { extract, extractGithubStream } = require('./archive');
const { deploymentPath, deploymentsDir } = require('../projects');
const routing = require('./routing');
const builder = require('./builder');

fs.mkdirSync(deploymentsDir, { recursive: true });

// ---- Hàng đợi (tối đa 2 deploy chạy cùng lúc) ----
const queue = [];
let running = 0;
function pump() {
  while (running < 2 && queue.length) {
    const job = queue.shift();
    running++;
    job().finally(() => { running--; pump(); });
  }
}

function appendLog(id, line) {
  const stamp = new Date().toISOString().slice(11, 19);
  run("UPDATE deployments SET log = substr(log || ?, -20000) WHERE id = ?", `[${stamp}] ${line}\n`, id);
}

/** Chủ project có được chạy lệnh build trên server không. */
/** Mọi người đều được build? (BUILD_FOR=all, hoặc auto + sandbox chạy được) */
function buildForEveryone() {
  if (config.buildFor === 'all') return true;
  return config.buildFor === 'auto' && require('./sandbox').ready();
}

function canBuild(project) {
  if (config.buildFor === 'off') return false;
  if (buildForEveryone()) return true;
  const owner = get('SELECT email, can_build FROM users WHERE id = ?', project.user_id);
  return Boolean(owner && (owner.can_build || require('../auth').isAdmin(owner)));
}

function projectEnv(project) {
  const env = {};
  for (const row of all('SELECT key, value FROM env_vars WHERE project_id = ?', project.id)) {
    try { env[row.key] = decrypt(row.value); } catch { /* khoá đổi */ }
  }
  return env;
}

function githubToken(project) {
  const owner = get('SELECT github_token FROM users WHERE id = ?', project.user_id);
  try { return (owner && decrypt(owner.github_token)) || config.githubToken; } catch { return config.githubToken; }
}

const encRef = (r) => r.split('/').map(encodeURIComponent).join('/');

async function fetchGithub(project, ref, log) {
  const token = githubToken(project);
  const url = token
    ? `https://api.github.com/repos/${project.repo}/tarball/${encRef(ref)}`
    : `https://codeload.github.com/${project.repo}/tar.gz/${encRef(ref)}`;
  log(`Tải ${project.repo}@${ref}${token ? ' (có token GitHub)' : ''}…`);
  const headers = { 'user-agent': 'hostify', accept: 'application/vnd.github+json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(5 * 60 * 1000) });
  if (res.status === 404) {
    throw new HttpError(404, token ? 'Không thấy repo hoặc nhánh (kiểm tra tên, nhánh và quyền truy cập).' : 'Không thấy repo hoặc nhánh. Repo private cần liên kết GitHub trong phần Tài khoản.');
  }
  if (!res.ok) throw new HttpError(502, `GitHub trả lỗi ${res.status}.`);
  const out = await extractGithubStream(res.body, {
    maxFiles: config.maxDeployFiles,
    maxBytes: config.maxDeployBytes,
    maxDownload: config.maxRepoDownloadBytes,
    rootDir: project.root_dir,
  });
  log(`Đã tải ${(out.downloaded / 1048576).toFixed(1)} MB, quét ${out.scanned} file${project.root_dir ? `, giữ ${out.files.size} file trong "${project.root_dir}/"` : ''}.`);
  if (project.root_dir && !out.files.size) throw new HttpError(400, `Không có thư mục "${project.root_dir}" trong nhánh ${ref}.`);
  return out;
}

async function commitMessage(project, sha) {
  try {
    const token = githubToken(project);
    const headers = { 'user-agent': 'hostify', accept: 'application/vnd.github+json' };
    if (token) headers.authorization = `Bearer ${token}`;
    const r = await fetch(`https://api.github.com/repos/${project.repo}/commits/${sha}`, { headers, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return '';
    const j = await r.json();
    return String((j.commit && j.commit.message) || '').split('\n')[0].slice(0, 200);
  } catch { return ''; }
}

function readJson(files, name, log) {
  const buf = files.get(name);
  if (!buf) return null;
  try { return JSON.parse(buf.toString('utf8')); } catch (e) {
    throw new HttpError(400, `${name} không phải JSON hợp lệ: ${e.message}`);
  }
}

/** Chạy toàn bộ quá trình build cho một deployment. */
async function build(dep, project, input) {
  const log = (l) => appendLog(dep.id, l);
  const dir = deploymentPath(dep.id);
  const tmp = dir + '.tmp';
  try {
    run("UPDATE deployments SET state = 'building' WHERE id = ?", dep.id);
    let files;
    let meta;
    if (dep.source === 'github') {
      ({ files, meta } = await fetchGithub(project, dep.ref, log));
    } else {
      log(`Giải nén ${(input.archive.length / 1024).toFixed(0)} KB…`);
      ({ files, meta } = await extract(input.archive, { maxFiles: config.maxDeployFiles, maxBytes: config.maxDeployBytes }));
    }
    if (!files.size) throw new HttpError(400, 'Không có file nào để deploy.');

    let sha = input.commitSha || '';
    if (!sha && meta.comment && /^[0-9a-f]{40}$/.test(meta.comment)) sha = meta.comment;
    let message = input.commitMessage || '';
    if (dep.source === 'github' && sha && !message) message = await commitMessage(project, sha);

    // Cấu hình: hostify.json, nếu không có thì đọc phần tương thích trong vercel.json.
    const raw = readJson(files, 'hostify.json') || readJson(files, 'vercel.json') || {};
    const cfg = routing.normalizeConfig(raw);
    if (cfg.outputDirectory) log(`Thư mục tĩnh: ${cfg.outputDirectory}/`);

    fs.rmSync(tmp, { recursive: true, force: true });
    let bytes = 0;
    for (const [rel, data] of files) {
      const target = path.join(tmp, rel);
      if (!target.startsWith(tmp + path.sep)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
      bytes += data.length;
    }
    const fns = routing.discoverFunctions([...files.keys()]);
    const { checkSyntax } = require('../functions/runtime');
    for (const f of fns) {
      const err = await checkSyntax(tmp, f.file);
      if (err) throw new HttpError(400, `Lỗi cú pháp trong ${f.file}: ${err}`);
    }
    if (fns.length) log(`Tìm thấy ${fns.length} serverless function: ${fns.map((f) => f.route).join(', ')}`);

    // React, Vite, Vue…: npm install + npm run build ngay trên server.
    const built = await builder.maybeBuild({ dir: tmp, cfg, env: projectEnv(project), log, allowed: canBuild(project) });
    let fileCount = files.size;
    if (built) {
      cfg.outputDirectory = built.outputDirectory;
      cfg.framework = built.framework;
      // SPA (React Router, Vue Router…): đường dẫn lạ trả về index.html, trừ khi đã tự cấu hình.
      if (built.spa && cfg.spa === undefined && !cfg.rewrites.length) cfg.spa = 'index.html';
      ({ files: fileCount, bytes } = builder.measure(tmp));
    } else {
      const staticPrefix = cfg.outputDirectory ? cfg.outputDirectory + '/' : '';
      const staticCount = [...files.keys()].filter((k) => k.startsWith(staticPrefix) && !k.startsWith('api/')).length;
      if (!staticCount && !fns.length) throw new HttpError(400, `Thư mục "${cfg.outputDirectory}" không có file nào.`);
      if (!files.has(staticPrefix + 'index.html') && !fns.length) log('Cảnh báo: không có index.html ở thư mục gốc.');
    }

    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);

    run(
      `UPDATE deployments SET state = 'ready', files = ?, bytes = ?, functions = ?, config = ?, commit_sha = ?, commit_message = ?, ready_at = ? WHERE id = ?`,
      fileCount, bytes, JSON.stringify(fns), JSON.stringify(cfg), sha, message, Date.now(), dep.id,
    );
    log(`Xong: ${fileCount} file, ${(bytes / 1024).toFixed(0)} KB.`);
    if (input.promote !== false) {
      run('UPDATE projects SET production_id = ?, updated_at = ? WHERE id = ?', dep.id, Date.now(), project.id);
      log('Đã đưa lên production.');
    }
    prune(project.id);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!(e instanceof HttpError)) console.error('[deploy]', dep.id, e);
    log('Lỗi: ' + (e instanceof HttpError ? e.message : 'lỗi hệ thống khi build.'));
    run("UPDATE deployments SET state = 'error', ready_at = ? WHERE id = ?", Date.now(), dep.id);
  }
}

/** Giữ lại KEEP_DEPLOYMENTS bản mới nhất (luôn giữ bản production). */
function prune(projectId) {
  const p = get('SELECT production_id FROM projects WHERE id = ?', projectId);
  const rows = all('SELECT id FROM deployments WHERE project_id = ? ORDER BY created_at DESC', projectId);
  rows.slice(config.keepDeployments).forEach((r) => {
    if (p && r.id === p.production_id) return;
    fs.rmSync(deploymentPath(r.id), { recursive: true, force: true });
    run('DELETE FROM deployments WHERE id = ?', r.id);
  });
}

/**
 * Xếp hàng một deployment mới.
 * @param project  hàng trong bảng projects
 * @param opts {source:'github'|'upload', ref?, archive?, commitSha?, commitMessage?, createdBy?, promote?}
 */
function enqueue(project, opts) {
  if (project.disabled) throw new HttpError(403, 'Project đang bị khoá.');
  if (opts.source === 'github' && !project.repo) throw new HttpError(400, 'Project chưa gắn repo GitHub.');
  const active = get("SELECT COUNT(*) AS n FROM deployments WHERE project_id = ? AND state IN ('queued','building')", project.id).n;
  if (active >= 2) throw new HttpError(429, 'Project đang có deploy chờ chạy, đợi chút rồi thử lại.');
  if (queue.length > 50) throw new HttpError(503, 'Máy chủ đang bận, thử lại sau.');
  const id = newId(16);
  const ref = opts.source === 'github' ? (opts.ref || project.branch) : '';
  run(
    `INSERT INTO deployments (id, project_id, source, ref, state, created_by, created_at) VALUES (?,?,?,?, 'queued', ?, ?)`,
    id, project.id, opts.source, ref, opts.createdBy || '', Date.now(),
  );
  appendLog(id, `Xếp hàng deploy từ ${opts.source === 'github' ? 'GitHub' : 'file tải lên'}.`);
  const dep = get('SELECT * FROM deployments WHERE id = ?', id);
  queue.push(() => build(dep, get('SELECT * FROM projects WHERE id = ?', project.id) || project, opts));
  pump();
  return dep;
}

function promote(project, deployId) {
  const d = get("SELECT * FROM deployments WHERE id = ? AND project_id = ?", deployId, project.id);
  if (!d) throw new HttpError(404, 'Không tìm thấy deployment.');
  if (d.state !== 'ready') throw new HttpError(400, 'Chỉ đưa lên được bản đã build xong.');
  run('UPDATE projects SET production_id = ?, updated_at = ? WHERE id = ?', d.id, Date.now(), project.id);
}

function removeDeployment(project, deployId) {
  if (project.production_id === deployId) throw new HttpError(400, 'Không xoá được bản đang chạy production. Hãy đưa bản khác lên trước.');
  const d = get("SELECT state FROM deployments WHERE id = ? AND project_id = ?", deployId, project.id);
  if (!d) throw new HttpError(404, 'Không tìm thấy deployment.');
  if (d.state === 'queued' || d.state === 'building') throw new HttpError(400, 'Deployment đang chạy.');
  fs.rmSync(deploymentPath(deployId), { recursive: true, force: true });
  run('DELETE FROM deployments WHERE id = ?', deployId);
}

// Khởi động lại giữa chừng → đánh dấu lỗi các bản đang dở.
run("UPDATE deployments SET state = 'error', log = log || ? WHERE state IN ('queued','building')", '[restart] Máy chủ khởi động lại khi đang deploy. Hãy deploy lại.\n');

module.exports = { enqueue, promote, removeDeployment, canBuild, buildForEveryone };
