'use strict';
// Base domains for projects (e.g. example.com) and users' custom domains.
const dns = require('dns').promises;
const crypto = require('crypto');
const config = require('./config');
const { get, all, run } = require('./db');
const { HttpError } = require('./validate');

const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;
const clean = (d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '').replace(/^\.+|\.+$/g, '');

// The default domain always exists; PROJECTS_DOMAINS entries are saved to the database on first run.
const now = Date.now();
for (const d of [config.projectsDomain, ...config.extraDomains]) {
  if (d) run('INSERT OR IGNORE INTO domains (name, created_at) VALUES (?, ?)', d, now);
}

let cached = null;
function list() {
  if (!cached) {
    const rows = all('SELECT name FROM domains ORDER BY created_at, name').map((r) => r.name);
    // Default first; longer domains first when matching suffixes.
    cached = [config.projectsDomain, ...rows.filter((d) => d !== config.projectsDomain)];
  }
  return cached;
}
const isDefault = (d) => d === config.projectsDomain;
const effective = (project) => (project && project.domain && list().includes(project.domain) ? project.domain : config.projectsDomain);

function add(name) {
  const d = clean(name);
  if (!DOMAIN_RE.test(d) && d !== 'localhost') throw new HttpError(400, 'Invalid domain.', 'domain');
  if (list().includes(d)) throw new HttpError(409, 'That domain already exists.', 'domain');
  run('INSERT INTO domains (name, created_at) VALUES (?, ?)', d, Date.now());
  cached = null;
  return d;
}

function remove(name) {
  const d = clean(name);
  if (isDefault(d)) throw new HttpError(400, 'The default domain (PROJECTS_DOMAIN) cannot be deleted.');
  // Projects on this domain move to the default domain.
  run('UPDATE projects SET domain = NULL WHERE domain = ?', d);
  run('DELETE FROM domains WHERE name = ?', d);
  cached = null;
}

/** Which base domain does this host belong to? Returns { domain, label } or null. */
function matchPlatformHost(host) {
  for (const d of [...list()].sort((a, b) => b.length - a.length)) {
    if (host.endsWith('.' + d)) return { domain: d, label: host.slice(0, -(d.length + 1)) };
  }
  return null;
}
const isPlatformApex = (host) => list().includes(host);

// ---- Custom domains (e.g. www.example.com) ----
const VERIFY_PREFIX = '_hostify';
function mainHost() {
  try { return config.publicOrigin ? new URL(config.publicOrigin).hostname : ''; } catch { return ''; }
}

function validateCustom(host) {
  const h = clean(host);
  if (!DOMAIN_RE.test(h)) throw new HttpError(400, 'Invalid domain, e.g. www.example.com', 'host');
  const main = mainHost();
  if (h === main || (main && h.endsWith('.' + main))) throw new HttpError(400, 'Hostify\'s own domain cannot be used.', 'host');
  if (isPlatformApex(h) || matchPlatformHost(h)) throw new HttpError(400, 'This domain belongs to Hostify. Change the subdomain under Domain instead.', 'host');
  return h;
}

function customOf(projectId) {
  return all('SELECT host, token, verified_at, created_at FROM custom_domains WHERE project_id = ? ORDER BY created_at', projectId)
    .map((r) => ({ host: r.host, verified: Boolean(r.verified_at), txtName: `${VERIFY_PREFIX}.${r.host}`, txtValue: r.token, createdAt: r.created_at }));
}

function addCustom(projectId, host) {
  const h = validateCustom(host);
  const owner = get('SELECT project_id FROM custom_domains WHERE host = ?', h);
  if (owner) throw new HttpError(409, owner.project_id === projectId ? 'The project already has this domain.' : 'This domain is used by another project.', 'host');
  if (get('SELECT COUNT(*) AS n FROM custom_domains WHERE project_id = ?', projectId).n >= 20) throw new HttpError(400, 'Up to 20 custom domains per project.');
  run('INSERT INTO custom_domains (host, project_id, token, created_at) VALUES (?,?,?,?)', h, projectId, 'hostify-verify=' + crypto.randomBytes(12).toString('hex'), Date.now());
  return h;
}

/** Check the _hostify.<host> TXT record; mark the domain verified if it matches. */
async function verifyCustom(projectId, host) {
  const row = get('SELECT * FROM custom_domains WHERE host = ? AND project_id = ?', clean(host), projectId);
  if (!row) throw new HttpError(404, 'Domain not found.');
  let records = [];
  try { records = (await dns.resolveTxt(`${VERIFY_PREFIX}.${row.host}`)).map((r) => r.join('')); } catch { records = []; }
  if (!records.includes(row.token)) {
    throw new HttpError(400, `TXT record ${VERIFY_PREFIX}.${row.host} = ${row.token} not found yet. DNS changes can take a few minutes.`);
  }
  run('UPDATE custom_domains SET verified_at = ? WHERE host = ?', Date.now(), row.host);
  return true;
}

function removeCustom(projectId, host) {
  run('DELETE FROM custom_domains WHERE host = ? AND project_id = ?', clean(host), projectId);
}

/** Which project uses this (verified) custom domain? */
function projectForCustomHost(host) {
  const r = get('SELECT project_id FROM custom_domains WHERE host = ? AND verified_at IS NOT NULL', host);
  return r ? r.project_id : null;
}

module.exports = {
  list, isDefault, effective, add, remove, matchPlatformHost, isPlatformApex,
  customOf, addCustom, verifyCustom, removeCustom, projectForCustomHost, clean,
};
