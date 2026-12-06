'use strict';
// Local SQLite database (node:sqlite, built into Node 22.13+). Everything lives in data/hostify.db.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

process.removeAllListeners('warning'); // hide node:sqlite's ExperimentalWarning on some Node versions
process.on('warning', (w) => { if (w.name !== 'ExperimentalWarning') console.warn(w); });
const { DatabaseSync } = require('node:sqlite');

fs.mkdirSync(config.dataRoot, { recursive: true });
const db = new DatabaseSync(path.join(config.dataRoot, 'hostify.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT,
  github_id INTEGER UNIQUE,
  github_login TEXT,
  github_token TEXT,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  repo TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT 'main',
  root_dir TEXT NOT NULL DEFAULT '',
  production_id TEXT,
  webhook_secret TEXT NOT NULL,
  deploy_hook TEXT NOT NULL UNIQUE,
  auto_deploy INTEGER NOT NULL DEFAULT 1,
  disabled INTEGER NOT NULL DEFAULT 0,
  disabled_reason TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS projects_user ON projects(user_id);
CREATE TABLE IF NOT EXISTS deployments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source TEXT NOT NULL,
  ref TEXT NOT NULL DEFAULT '',
  commit_sha TEXT NOT NULL DEFAULT '',
  commit_message TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL,
  log TEXT NOT NULL DEFAULT '',
  files INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0,
  functions TEXT NOT NULL DEFAULT '[]',
  config TEXT NOT NULL DEFAULT '{}',
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  ready_at INTEGER
);
CREATE INDEX IF NOT EXISTS deployments_project ON deployments(project_id, created_at);
CREATE TABLE IF NOT EXISTS env_vars (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, key)
);
CREATE TABLE IF NOT EXISTS kv (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  size INTEGER NOT NULL,
  expires_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, key)
);
CREATE TABLE IF NOT EXISTS fn_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  deployment_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  output TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS fn_logs_project ON fn_logs(project_id, id);
`);

// Add columns to databases created by older versions.
const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
if (!userCols.has('terms_version')) db.exec('ALTER TABLE users ADD COLUMN terms_version TEXT');
if (!userCols.has('terms_accepted_at')) db.exec('ALTER TABLE users ADD COLUMN terms_accepted_at INTEGER');
// Permission to run builds (npm install / npm run build) without the sandbox.
if (!userCols.has('can_build')) db.exec('ALTER TABLE users ADD COLUMN can_build INTEGER NOT NULL DEFAULT 0');
// Project base domain (NULL = default domain).
const projectCols = new Set(db.prepare('PRAGMA table_info(projects)').all().map((c) => c.name));
if (!projectCols.has('domain')) db.exec('ALTER TABLE projects ADD COLUMN domain TEXT');
db.exec(`
CREATE TABLE IF NOT EXISTS domains (
  name TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS custom_domains (
  host TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  verified_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS custom_domains_project ON custom_domains(project_id);
`);

/** Prepared statements, cached by SQL text. */
const cache = new Map();
function stmt(sql) {
  let s = cache.get(sql);
  if (!s) { s = db.prepare(sql); cache.set(sql, s); }
  return s;
}
const get = (sql, ...a) => stmt(sql).get(...a);
const all = (sql, ...a) => stmt(sql).all(...a);
const run = (sql, ...a) => stmt(sql).run(...a);
function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ---- Server secret key (encrypts GitHub tokens and environment variables) ----
const keyFile = path.join(config.dataRoot, 'secret.key');
let secret;
if (process.env.SECRET_KEY) secret = crypto.createHash('sha256').update(process.env.SECRET_KEY).digest();
else if (fs.existsSync(keyFile)) secret = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
else { secret = crypto.randomBytes(32); fs.writeFileSync(keyFile, secret.toString('hex'), { mode: 0o600 }); }

function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', secret, iv);
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return 'v1:' + Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}
function decrypt(blob) {
  if (!blob) return '';
  if (!blob.startsWith('v1:')) return blob;
  const b = Buffer.from(blob.slice(3), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', secret, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

const ALPHA = 'abcdefghijkmnpqrstuvwxyz23456789';
function newId(len = 12) {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHA[bytes[i] % ALPHA.length];
  return s;
}
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hmac = (s) => crypto.createHmac('sha256', secret).update(String(s)).digest('hex');

module.exports = { db, get, all, run, tx, encrypt, decrypt, newId, sha256, hmac };
