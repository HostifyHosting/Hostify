'use strict';
// Create a deployment: fetch source (GitHub / upload) → extract → read hostify.json → build if needed
// → find serverless functions in api/ → syntax check → promote to production.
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

// ---- Queue (at most 2 deployments at once) ----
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

/** Can everyone build? (BUILD_FOR=all, or auto + a working sandbox) */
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
    try { env[row.key] = decrypt(row.value); } catch { /* key changed */ }
  }
  return env;
}

function githubToken(project) {
  return githubTokens(project)[0] || '';
}

/** Tokens to try, best first: the owner's linked GitHub account, then the server's GITHUB_TOKEN. */
function githubTokens(project) {
  const owner = get('SELECT github_token FROM users WHERE id = ?', project.user_id);
  let user = '';
  try { user = (owner && owner.github_token && decrypt(owner.github_token)) || ''; } catch { /* key changed */ }
  return [...new Set([user, config.githubToken].filter(Boolean))];
}

const encRef = (r) => r.split('/').map(encodeURIComponent).join('/');

async function fetchGithub(project, ref, log) {
  const tokens = githubTokens(project);
  const userToken = tokens[0] && tokens[0] !== config.githubToken ? tokens[0] : '';
  // Try each token; a rejected token (401) falls through to the next one and finally to an anonymous download.
  const attempts = [...tokens, ''];
  let res = null;
  let rejected = false;
  for (const token of attempts) {
    const url = token
      ? `https://api.github.com/repos/${project.repo}/tarball/${encRef(ref)}`
      : `https://codeload.github.com/${project.repo}/tar.gz/${encRef(ref)}`;
    log(`Downloading ${project.repo}@${ref}${token ? (token === userToken ? ' (with your GitHub account)' : ' (with the server token)') : ''}…`);
    const headers = { 'user-agent': 'hostify', accept: 'application/vnd.github+json' };
    if (token) headers.authorization = `Bearer ${token}`;
    res = await fetch(url, { headers, signal: AbortSignal.timeout(5 * 60 * 1000) });
    if (res.status !== 401 || !token) break;
    rejected = true;
    res.body?.cancel().catch(() => {});
    log(token === userToken
      ? 'GitHub rejected the token of your linked account (expired or revoked). Re-link GitHub under Account to deploy private repos.'
      : 'GitHub rejected the server token.');
  }
  if (res.status === 404 || (res.status === 401 && rejected)) {
    throw new HttpError(404, rejected
      ? 'Repo or branch not found without a valid token. If the repo is private, re-link GitHub under Account and deploy again.'
      : tokens.length ? 'Repo or branch not found (check the name, branch and access).' : 'Repo or branch not found. Private repos require linking GitHub under Account.');
  }
  if (!res.ok) throw new HttpError(502, `GitHub returned ${res.status}.`);
  const out = await extractGithubStream(res.body, {
    maxFiles: config.maxDeployFiles,
    maxBytes: config.maxDeployBytes,
    maxDownload: config.maxRepoDownloadBytes,
    rootDir: project.root_dir,
  });
  log(`Downloaded ${(out.downloaded / 1048576).toFixed(1)} MB, scanned ${out.scanned} files${project.root_dir ? `, kept ${out.files.size} in "${project.root_dir}/"` : ''}.`);
  if (project.root_dir && !out.files.size) throw new HttpError(400, `Folder "${project.root_dir}" not found on branch ${ref}.`);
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
    throw new HttpError(400, `${name} is not valid JSON: ${e.message}`);
  }
}

/** Run the whole pipeline for one deployment. */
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
      log(`Extracting ${(input.archive.length / 1024).toFixed(0)} KB…`);
      ({ files, meta } = await extract(input.archive, { maxFiles: config.maxDeployFiles, maxBytes: config.maxDeployBytes }));
    }
    if (!files.size) throw new HttpError(400, 'No files to deploy.');

    let sha = input.commitSha || '';
    if (!sha && meta.comment && /^[0-9a-f]{40}$/.test(meta.comment)) sha = meta.comment;
    let message = input.commitMessage || '';
    if (dep.source === 'github' && sha && !message) message = await commitMessage(project, sha);

    // Config: hostify.json, falling back to the compatible parts of vercel.json.
    const raw = readJson(files, 'hostify.json') || readJson(files, 'vercel.json') || {};
    const cfg = routing.normalizeConfig(raw);
    if (cfg.outputDirectory) log(`Static folder: ${cfg.outputDirectory}/`);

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
      if (err) throw new HttpError(400, `Syntax error in ${f.file}: ${err}`);
    }
    if (fns.length) log(`Found ${fns.length} serverless function(s): ${fns.map((f) => f.route).join(', ')}`);

    // React, Vite, Vue…: npm install + npm run build in the sandbox.
    const built = await builder.maybeBuild({ dir: tmp, cfg, env: projectEnv(project), log, allowed: canBuild(project) });
    let fileCount = files.size;
    if (built) {
      cfg.outputDirectory = built.outputDirectory;
      cfg.framework = built.framework;
      // SPA (React Router, Vue Router…): unknown paths return index.html unless configured otherwise.
      if (built.spa && cfg.spa === undefined && !cfg.rewrites.length) cfg.spa = 'index.html';
      ({ files: fileCount, bytes } = builder.measure(tmp));
    } else {
      const staticPrefix = cfg.outputDirectory ? cfg.outputDirectory + '/' : '';
      const staticCount = [...files.keys()].filter((k) => k.startsWith(staticPrefix) && !k.startsWith('api/')).length;
      if (!staticCount && !fns.length) throw new HttpError(400, `Folder "${cfg.outputDirectory}" is empty.`);
      if (!files.has(staticPrefix + 'index.html') && !fns.length) log('Warning: no index.html at the root.');
    }

    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);

    run(
      `UPDATE deployments SET state = 'ready', files = ?, bytes = ?, functions = ?, config = ?, commit_sha = ?, commit_message = ?, ready_at = ? WHERE id = ?`,
      fileCount, bytes, JSON.stringify(fns), JSON.stringify(cfg), sha, message, Date.now(), dep.id,
    );
    log(`Done: ${fileCount} files, ${(bytes / 1024).toFixed(0)} KB.`);
    if (input.promote !== false) {
      run('UPDATE projects SET production_id = ?, updated_at = ? WHERE id = ?', dep.id, Date.now(), project.id);
      log('Promoted to production.');
    }
    prune(project.id);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!(e instanceof HttpError)) console.error('[deploy]', dep.id, e);
    log('Error: ' + (e instanceof HttpError ? e.message : 'internal error during the build.'));
    run("UPDATE deployments SET state = 'error', ready_at = ? WHERE id = ?", Date.now(), dep.id);
  }
}

/** Keep the KEEP_DEPLOYMENTS newest deployments (production is always kept). */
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
 * Queue a new deployment.
 * @param project  a projects row
 * @param opts {source:'github'|'upload', ref?, archive?, commitSha?, commitMessage?, createdBy?, promote?}
 */
function enqueue(project, opts) {
  if (project.disabled) throw new HttpError(403, 'This project is suspended.');
  if (opts.source === 'github' && !project.repo) throw new HttpError(400, 'This project has no GitHub repo.');
  const active = get("SELECT COUNT(*) AS n FROM deployments WHERE project_id = ? AND state IN ('queued','building')", project.id).n;
  if (active >= 2) throw new HttpError(429, 'A deployment is already queued for this project. Try again shortly.');
  if (queue.length > 50) throw new HttpError(503, 'Server is busy. Try again later.');
  const id = newId(16);
  const ref = opts.source === 'github' ? (opts.ref || project.branch) : '';
  run(
    `INSERT INTO deployments (id, project_id, source, ref, state, created_by, created_at) VALUES (?,?,?,?, 'queued', ?, ?)`,
    id, project.id, opts.source, ref, opts.createdBy || '', Date.now(),
  );
  appendLog(id, `Queued deployment from ${opts.source === 'github' ? 'GitHub' : 'upload'}.`);
  const dep = get('SELECT * FROM deployments WHERE id = ?', id);
  queue.push(() => build(dep, get('SELECT * FROM projects WHERE id = ?', project.id) || project, opts));
  pump();
  return dep;
}

function promote(project, deployId) {
  const d = get("SELECT * FROM deployments WHERE id = ? AND project_id = ?", deployId, project.id);
  if (!d) throw new HttpError(404, 'Deployment not found.');
  if (d.state !== 'ready') throw new HttpError(400, 'Only finished deployments can be promoted.');
  run('UPDATE projects SET production_id = ?, updated_at = ? WHERE id = ?', d.id, Date.now(), project.id);
}

function removeDeployment(project, deployId) {
  if (project.production_id === deployId) throw new HttpError(400, 'The production deployment cannot be deleted. Promote another one first.');
  const d = get("SELECT state FROM deployments WHERE id = ? AND project_id = ?", deployId, project.id);
  if (!d) throw new HttpError(404, 'Deployment not found.');
  if (d.state === 'queued' || d.state === 'building') throw new HttpError(400, 'This deployment is still running.');
  fs.rmSync(deploymentPath(deployId), { recursive: true, force: true });
  run('DELETE FROM deployments WHERE id = ?', deployId);
}

// Restarted mid-build → mark unfinished deployments as failed.
run("UPDATE deployments SET state = 'error', log = log || ? WHERE state IN ('queued','building')", '[restart] The server restarted during this deployment. Please redeploy.\n');

module.exports = { enqueue, promote, removeDeployment, canBuild, buildForEveryone };
