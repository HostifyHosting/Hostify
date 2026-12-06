'use strict';
const crypto = require('crypto');
const express = require('express');
const config = require('../config');
const { get, all, run, encrypt, decrypt } = require('../db');
const auth = require('../auth');
const projects = require('../projects');
const deploy = require('../deploy');
const { HttpError } = require('../validate');
const { ah } = require('../http');
const { createLimiter, clientIp } = require('../ip');
const domains = require('../domains');

const router = express.Router();
const deployLimiter = createLimiter({ limit: config.deploysPerHour, windowMs: 60 * 60 * 1000 });

function origin(req) {
  return config.publicOrigin || `${req.protocol}://${req.get('host')}`;
}

function publicDeployment(d, project, withLog = false) {
  const out = {
    id: d.id,
    url: projects.projectUrl(project, d.id),
    source: d.source,
    ref: d.ref,
    commit: d.commit_sha,
    message: d.commit_message,
    state: d.state,
    files: d.files,
    bytes: d.bytes,
    functions: JSON.parse(d.functions || '[]').map((f) => ({ route: f.route, file: f.file })),
    createdBy: d.created_by,
    createdAt: d.created_at,
    readyAt: d.ready_at,
  };
  if (withLog) out.log = d.log;
  return out;
}

function limitDeploy(req) {
  const wait = deployLimiter.hit(req.user ? req.user.id : clientIp(req));
  if (wait) throw new HttpError(429, `Too many deployments. Try again in ${Math.ceil(wait / 60)} min.`);
}

function ghToken(user) {
  try { return user.github_token ? decrypt(user.github_token) : ''; } catch { return ''; }
}

/** Try to create the GitHub webhook automatically (needs GitHub linked with admin:repo_hook). */
async function ensureWebhook(req, project) {
  const token = ghToken(req.user);
  if (!token || !project.repo) return { auto: false };
  const url = `${origin(req)}/api/hooks/github/${project.id}`;
  try {
    const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'hostify', 'content-type': 'application/json' };
    const list = await fetch(`https://api.github.com/repos/${project.repo}/hooks`, { headers, signal: AbortSignal.timeout(10000) });
    if (list.ok && (await list.json()).some((h) => h.config && h.config.url === url)) return { auto: true };
    const r = await fetch(`https://api.github.com/repos/${project.repo}/hooks`, {
      method: 'POST', headers, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ name: 'web', active: true, events: ['push'], config: { url, content_type: 'json', secret: project.webhook_secret, insecure_ssl: '0' } }),
    });
    return { auto: r.ok };
  } catch { return { auto: false }; }
}

router.use(auth.requireUser);

router.get('/projects', (req, res) => {
  const rows = all('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC', req.user.id);
  res.json({ projects: rows.map((p) => projects.publicProject(p)), limit: config.maxProjectsPerUser });
});

router.post('/projects', ah(async (req, res) => {
  const p = projects.create(req.user.id, req.body || {});
  let webhook = { auto: false };
  if (p.repo) {
    webhook = await ensureWebhook(req, p);
    if (req.body.deploy !== false) {
      limitDeploy(req);
      deploy.enqueue(p, { source: 'github', createdBy: req.user.email || req.user.github_login || '' });
    }
  }
  res.status(201).json({ project: projects.publicProject(get('SELECT * FROM projects WHERE id = ?', p.id), { full: true }), webhook });
}));

router.get('/projects/:slug', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  res.json({
    project: projects.publicProject(p, { full: true }),
    webhookUrl: `${origin(req)}/api/hooks/github/${p.id}`,
    deployHookUrl: `${origin(req)}/api/hooks/deploy/${p.deploy_hook}`,
    domain: domains.effective(p),
    domains: domains.list(),
    canBuild: deploy.canBuild(p),
  });
});

router.patch('/projects/:slug', ah(async (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const b = req.body || {};
  const parsed = b.repo !== undefined ? projects.parseRepoUrl(b.repo) : { repo: p.repo };
  const repo = parsed.repo;
  const branch = projects.validateBranch(parsed.branch || (b.branch !== undefined ? b.branch : p.branch));
  const rootDir = projects.validateRootDir(parsed.rootDir !== undefined ? parsed.rootDir : (b.rootDir !== undefined ? b.rootDir : p.root_dir));
  const autoDeploy = b.autoDeploy !== undefined ? (b.autoDeploy ? 1 : 0) : p.auto_deploy;
  run('UPDATE projects SET repo = ?, branch = ?, root_dir = ?, auto_deploy = ?, updated_at = ? WHERE id = ?', repo, branch, rootDir, autoDeploy, Date.now(), p.id);
  let updated = get('SELECT * FROM projects WHERE id = ?', p.id);
  // Change subdomain / base domain.
  if (b.slug !== undefined || b.domain !== undefined) updated = projects.rename(updated, { slug: b.slug, domain: b.domain });
  const webhook = repo && repo !== p.repo ? await ensureWebhook(req, updated) : undefined;
  res.json({ project: projects.publicProject(updated, { full: true }), webhook });
}));

router.delete('/projects/:slug', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  if (String((req.body || {}).confirm || '') !== p.slug) throw new HttpError(400, 'Type the project name exactly to confirm deletion.', 'confirm');
  projects.remove(p.id);
  res.json({ ok: true });
});

router.post('/projects/:slug/rotate-secrets', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const what = (req.body || {}).what;
  if (what === 'deployHook') run('UPDATE projects SET deploy_hook = ? WHERE id = ?', crypto.randomBytes(18).toString('base64url'), p.id);
  else if (what === 'webhookSecret') run('UPDATE projects SET webhook_secret = ? WHERE id = ?', crypto.randomBytes(24).toString('hex'), p.id);
  else throw new HttpError(400, 'Nothing to change.');
  res.json({ project: projects.publicProject(get('SELECT * FROM projects WHERE id = ?', p.id), { full: true }) });
});

router.post('/projects/:slug/webhook', ah(async (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  if (!p.repo) throw new HttpError(400, 'This project has no repo.');
  if (!ghToken(req.user)) throw new HttpError(400, 'Link GitHub under Account first.');
  const r = await ensureWebhook(req, p);
  if (!r.auto) throw new HttpError(502, 'GitHub refused to create the webhook. You need admin access to the repo, or add the webhook manually.');
  res.json({ ok: true });
}));

// ---- Deployments ----
router.get('/projects/:slug/deployments', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const rows = all('SELECT * FROM deployments WHERE project_id = ? ORDER BY created_at DESC LIMIT 50', p.id);
  res.json({ deployments: rows.map((d) => publicDeployment(d, p)), productionId: p.production_id });
});

router.post('/projects/:slug/deployments', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  limitDeploy(req);
  const ref = req.body && req.body.ref ? projects.validateBranch(req.body.ref) : undefined;
  const d = deploy.enqueue(p, { source: 'github', ref, createdBy: req.user.email || req.user.github_login || '', promote: !(req.body && req.body.preview) });
  res.status(202).json({ deployment: publicDeployment(d, p) });
});

router.post('/projects/:slug/upload', express.raw({ type: () => true, limit: config.maxDeployBytes + 1024 * 1024 }), (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'No file received.');
  limitDeploy(req);
  const d = deploy.enqueue(p, { source: 'upload', archive: req.body, createdBy: req.user.email || req.user.github_login || '', promote: req.query.preview !== '1' });
  res.status(202).json({ deployment: publicDeployment(d, p) });
});

router.get('/projects/:slug/deployments/:id', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const d = get('SELECT * FROM deployments WHERE id = ? AND project_id = ?', req.params.id, p.id);
  if (!d) throw new HttpError(404, 'Deployment not found.');
  res.json({ deployment: publicDeployment(d, p, true), isProduction: p.production_id === d.id });
});

router.post('/projects/:slug/deployments/:id/promote', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  deploy.promote(p, req.params.id);
  res.json({ ok: true });
});

router.delete('/projects/:slug/deployments/:id', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  deploy.removeDeployment(p, req.params.id);
  res.json({ ok: true });
});

// ---- Custom domains ----
router.post('/projects/:slug/domains', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const host = domains.addCustom(p.id, (req.body || {}).host);
  res.status(201).json({ host, customDomains: domains.customOf(p.id) });
});
router.post('/projects/:slug/domains/:host/verify', ah(async (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  await domains.verifyCustom(p.id, req.params.host);
  res.json({ ok: true, customDomains: domains.customOf(p.id) });
}));
router.delete('/projects/:slug/domains/:host', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  domains.removeCustom(p.id, req.params.host);
  res.json({ ok: true, customDomains: domains.customOf(p.id) });
});

// ---- Environment variables ----
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
router.get('/projects/:slug/env', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const vars = all('SELECT key, value, updated_at FROM env_vars WHERE project_id = ? ORDER BY key', p.id).map((r) => {
    let value = '';
    try { value = decrypt(r.value); } catch { value = ''; }
    return { key: r.key, value, updatedAt: r.updated_at };
  });
  res.json({ env: vars });
});

router.put('/projects/:slug/env', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const { key, value } = req.body || {};
  if (!ENV_KEY.test(String(key || ''))) throw new HttpError(400, 'Variable names may only contain letters, digits and underscores, and cannot start with a digit.', 'key');
  if (/^HOSTIFY/i.test(key)) throw new HttpError(400, 'Names starting with HOSTIFY are reserved.', 'key');
  if (typeof value !== 'string' || value.length > 64 * 1024) throw new HttpError(400, 'Values are limited to 64 KB.', 'value');
  const count = get('SELECT COUNT(*) AS n FROM env_vars WHERE project_id = ? AND key != ?', p.id, key).n;
  if (count >= config.maxEnvVars) throw new HttpError(400, `Up to ${config.maxEnvVars} variables per project.`);
  run(`INSERT INTO env_vars (project_id, key, value, updated_at) VALUES (?,?,?,?)
       ON CONFLICT(project_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, p.id, key, encrypt(value), Date.now());
  res.json({ ok: true });
});

router.delete('/projects/:slug/env/:key', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  run('DELETE FROM env_vars WHERE project_id = ? AND key = ?', p.id, req.params.key);
  res.json({ ok: true });
});

// ---- Log function ----
router.get('/projects/:slug/logs', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const before = Number(req.query.before) || Number.MAX_SAFE_INTEGER;
  const after = Number(req.query.after) || 0;
  const rows = all('SELECT id, deployment_id, ts, method, path, status, duration_ms, output FROM fn_logs WHERE project_id = ? AND id < ? AND id > ? ORDER BY id DESC LIMIT 100', p.id, before, after);
  res.json({ logs: rows.map((r) => ({ id: r.id, deploymentId: r.deployment_id, ts: r.ts, method: r.method, path: r.path, status: r.status, durationMs: r.duration_ms, output: r.output })) });
});

router.delete('/projects/:slug/logs', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  run('DELETE FROM fn_logs WHERE project_id = ?', p.id);
  res.json({ ok: true });
});

// ---- KV (view / edit from the dashboard) ----
router.get('/projects/:slug/kv', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const prefix = String(req.query.prefix || '');
  const cursor = String(req.query.cursor || '');
  const rows = all(
    'SELECT key, size, expires_at, updated_at FROM kv WHERE project_id = ? AND substr(key,1,?) = ? AND key > ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY key LIMIT 101',
    p.id, prefix.length, prefix, cursor, Date.now(),
  );
  const usage = get('SELECT COUNT(*) AS n, COALESCE(SUM(size),0) AS bytes FROM kv WHERE project_id = ?', p.id);
  res.json({
    keys: rows.slice(0, 100).map((r) => ({ key: r.key, size: r.size, expiresAt: r.expires_at, updatedAt: r.updated_at })),
    cursor: rows.length > 100 ? rows[99].key : null,
    usage: { keys: usage.n, bytes: usage.bytes, quota: config.kvQuotaBytes },
  });
});

router.get('/projects/:slug/kv/item', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const row = get('SELECT key, value, expires_at FROM kv WHERE project_id = ? AND key = ?', p.id, String(req.query.key || ''));
  if (!row) throw new HttpError(404, 'Key not found.');
  res.json({ key: row.key, value: row.value, expiresAt: row.expires_at });
});

router.put('/projects/:slug/kv/item', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  const { key, value } = req.body || {};
  if (typeof key !== 'string' || !key || Buffer.byteLength(key) > 512) throw new HttpError(400, 'Keys must be 1–512 bytes.', 'key');
  try { JSON.parse(value); } catch { throw new HttpError(400, 'Value must be valid JSON (wrap strings in double quotes).', 'value'); }
  const size = Buffer.byteLength(key) + Buffer.byteLength(value);
  const used = get('SELECT COALESCE(SUM(size),0) AS n FROM kv WHERE project_id = ? AND key != ?', p.id, key).n;
  if (used + size > config.kvQuotaBytes) throw new HttpError(400, 'KV storage is full.');
  run(`INSERT INTO kv (project_id, key, value, size, expires_at, updated_at) VALUES (?,?,?,?,NULL,?)
       ON CONFLICT(project_id, key) DO UPDATE SET value = excluded.value, size = excluded.size, expires_at = NULL, updated_at = excluded.updated_at`,
  p.id, key, value, size, Date.now());
  res.json({ ok: true });
});

router.delete('/projects/:slug/kv/item', (req, res) => {
  const p = projects.bySlugForUser(req.params.slug, req.user);
  run('DELETE FROM kv WHERE project_id = ? AND key = ?', p.id, String(req.query.key || ''));
  res.json({ ok: true });
});

// ---- GitHub: the user's repositories ----
router.get('/github/repos', ah(async (req, res) => {
  const token = ghToken(req.user);
  if (!token) return res.json({ linked: false, repos: [] });
  const r = await fetch('https://api.github.com/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member', {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'hostify' },
    signal: AbortSignal.timeout(10000),
  });
  if (r.status === 401) return res.json({ linked: false, expired: true, repos: [] });
  if (!r.ok) throw new HttpError(502, 'Could not load repositories from GitHub.');
  const list = await r.json();
  res.json({ linked: true, repos: list.map((x) => ({ fullName: x.full_name, private: x.private, defaultBranch: x.default_branch, pushedAt: x.pushed_at, description: x.description })) });
}));

// ---- Admin ----
const admin = express.Router();
admin.use(auth.requireAdmin);
admin.get('/overview', (req, res) => {
  const users = all('SELECT id, email, name, github_login, disabled, can_build, created_at, (SELECT COUNT(*) FROM projects WHERE user_id = users.id) AS projects FROM users ORDER BY created_at DESC LIMIT 500');
  const list = all('SELECT p.*, u.email AS owner FROM projects p JOIN users u ON u.id = p.user_id ORDER BY p.updated_at DESC LIMIT 500');
  const stats = {
    users: get('SELECT COUNT(*) AS n FROM users').n,
    projects: get('SELECT COUNT(*) AS n FROM projects').n,
    deployments: get('SELECT COUNT(*) AS n, COALESCE(SUM(bytes),0) AS bytes FROM deployments').n,
    storage: get('SELECT COALESCE(SUM(bytes),0) AS b FROM deployments').b,
    invocations24h: get('SELECT COUNT(*) AS n FROM fn_logs WHERE ts > ?', Date.now() - 86400000).n,
  };
  res.json({
    stats,
    buildFor: config.buildFor,
    buildEveryone: require('../deploy').buildForEveryone(),
    sandbox: { ready: require('../deploy/sandbox').ready(), reason: require('../deploy/sandbox').state.reason },
    domains: domains.list().map((d) => ({ name: d, isDefault: domains.isDefault(d), projects: get('SELECT COUNT(*) AS n FROM projects WHERE COALESCE(domain, ?) = ?', domains.list()[0], d).n })),
    users: users.map((u) => ({ ...u, disabled: Boolean(u.disabled), canBuild: config.buildFor !== 'off' && (Boolean(u.can_build) || auth.isAdmin(u) || require('../deploy').buildForEveryone()), admin: auth.isAdmin(u) })),
    projects: list.map((p) => ({ ...projects.publicProject(p), owner: p.owner })),
  });
});
admin.post('/users/:id/build', (req, res) => {
  run('UPDATE users SET can_build = ? WHERE id = ?', req.body && req.body.canBuild ? 1 : 0, req.params.id);
  res.json({ ok: true });
});
admin.post('/domains', (req, res) => {
  res.status(201).json({ domain: domains.add((req.body || {}).domain) });
});
admin.delete('/domains/:name', (req, res) => {
  domains.remove(req.params.name);
  res.json({ ok: true });
});
admin.post('/projects/:slug/disable', (req, res) => {
  const p = get('SELECT id FROM projects WHERE slug = ?', req.params.slug);
  if (!p) throw new HttpError(404, 'Project not found.');
  const disabled = Boolean(req.body && req.body.disabled);
  run('UPDATE projects SET disabled = ?, disabled_reason = ? WHERE id = ?', disabled ? 1 : 0, disabled ? String(req.body.reason || '').slice(0, 200) : '', p.id);
  res.json({ ok: true });
});
admin.post('/users/:id/disable', (req, res) => {
  if (req.params.id === req.user.id) throw new HttpError(400, 'You cannot suspend yourself.');
  const disabled = Boolean(req.body && req.body.disabled);
  run('UPDATE users SET disabled = ? WHERE id = ?', disabled ? 1 : 0, req.params.id);
  if (disabled) run('DELETE FROM sessions WHERE user_id = ?', req.params.id);
  res.json({ ok: true });
});

// ---- Webhooks (no session; authenticated by signature / token) ----
const hooks = express.Router();
hooks.post('/github/:projectId', express.raw({ type: () => true, limit: '5mb' }), (req, res) => {
  const p = get('SELECT * FROM projects WHERE id = ?', req.params.projectId);
  const sig = String(req.get('x-hub-signature-256') || '');
  if (!p || !Buffer.isBuffer(req.body)) return res.status(404).json({ error: 'Not found.' });
  const expected = 'sha256=' + crypto.createHmac('sha256', p.webhook_secret).update(req.body).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }
  const event = req.get('x-github-event');
  if (event === 'ping') return res.json({ ok: true, pong: true });
  if (event !== 'push') return res.json({ ok: true, ignored: event });
  let payload;
  try { payload = JSON.parse(req.body.toString('utf8')); } catch { return res.status(400).json({ error: 'Invalid JSON.' }); }
  if (!p.auto_deploy) return res.json({ ok: true, ignored: 'auto deploy is off' });
  if (payload.deleted) return res.json({ ok: true, ignored: 'branch deleted' });
  const branch = String(payload.ref || '').replace(/^refs\/heads\//, '');
  const isProd = branch === p.branch;
  const d = deploy.enqueue(p, {
    source: 'github',
    ref: isProd ? p.branch : payload.after || branch,
    commitSha: payload.after,
    commitMessage: payload.head_commit ? String(payload.head_commit.message || '').split('\n')[0].slice(0, 200) : '',
    createdBy: (payload.pusher && payload.pusher.name) || 'github',
    promote: isProd, // other branches → preview deployment
  });
  res.status(202).json({ ok: true, deployment: d.id, production: isProd });
});

hooks.post('/deploy/:token', (req, res) => {
  const token = String(req.params.token || '');
  const p = token.length >= 20 ? get('SELECT * FROM projects WHERE deploy_hook = ?', token) : null;
  if (!p) return res.status(404).json({ error: 'Invalid deploy hook.' });
  const wait = deployLimiter.hit('hook|' + p.id);
  if (wait) return res.status(429).json({ error: 'Too many deployments.' });
  const d = deploy.enqueue(p, { source: 'github', createdBy: 'deploy hook' });
  res.status(202).json({ ok: true, deployment: d.id });
});

module.exports = { router, admin, hooks };
