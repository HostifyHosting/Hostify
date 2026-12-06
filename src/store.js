'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

const ID_RE = /^[a-z0-9]{8}$/;
const sites = new Map(); // id -> meta

function newId() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  let id;
  do {
    const bytes = crypto.randomBytes(8);
    id = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  } while (sites.has(id));
  return id;
}

const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
const dirOf = (id) => path.join(config.dataDir, id);

function writeAtomic(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

function saveMeta(meta) {
  writeAtomic(path.join(dirOf(meta.id), 'meta.json'), JSON.stringify(meta));
}

function remove(id, reason) {
  sites.delete(id);
  fs.rmSync(dirOf(id), { recursive: true, force: true });
  if (reason) console.log(`[store] removed ${id} (${reason})`);
}

function isAlive(meta) {
  return meta && Date.now() < meta.expiresAt;
}

function get(id) {
  if (!ID_RE.test(id)) return null;
  const meta = sites.get(id);
  if (!meta) return null;
  if (!isAlive(meta)) {
    remove(id, 'expired');
    return null;
  }
  return meta;
}

function readContent(id) {
  return JSON.parse(fs.readFileSync(path.join(dirOf(id), 'content.json'), 'utf8'));
}

function create(ip, content) {
  const id = newId();
  const token = crypto.randomBytes(24).toString('base64url');
  const now = Date.now();
  const meta = {
    id,
    ipHash: hash(ip),
    tokenHash: hash(token),
    createdAt: now,
    updatedAt: now,
    expiresAt: now + config.ttlMs,
    reports: [],
  };
  fs.mkdirSync(dirOf(id), { recursive: true });
  writeAtomic(path.join(dirOf(id), 'content.json'), JSON.stringify(content));
  saveMeta(meta);
  sites.set(id, meta);
  return { meta, token };
}

function checkToken(meta, token) {
  if (typeof token !== 'string' || !token) return false;
  const a = Buffer.from(hash(token));
  const b = Buffer.from(meta.tokenHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function update(meta, content) {
  writeAtomic(path.join(dirOf(meta.id), 'content.json'), JSON.stringify(content));
  meta.updatedAt = Date.now();
  saveMeta(meta);
}

/** Ghi nhận báo cáo; trả về true nếu trang bị gỡ. */
function report(meta, ip) {
  const h = hash(ip);
  if (!meta.reports.includes(h)) {
    meta.reports.push(h);
    saveMeta(meta);
    console.log(`[report] ${meta.id} reports=${meta.reports.length}`);
  }
  if (meta.reports.length >= config.reportThreshold) {
    remove(meta.id, 'reported');
    return true;
  }
  return false;
}

function countActiveByIp(ip) {
  const h = hash(ip);
  let n = 0;
  for (const m of sites.values()) if (m.ipHash === h && isAlive(m)) n++;
  return n;
}

function sweep() {
  for (const [id, meta] of sites) if (!isAlive(meta)) remove(id, 'expired');
}

function load() {
  fs.mkdirSync(config.dataDir, { recursive: true });
  for (const id of fs.readdirSync(config.dataDir)) {
    try {
      if (!ID_RE.test(id)) throw new Error('bad id');
      const meta = JSON.parse(fs.readFileSync(path.join(dirOf(id), 'meta.json'), 'utf8'));
      if (isAlive(meta)) sites.set(id, meta);
      else remove(id, 'expired on boot');
    } catch {
      fs.rmSync(dirOf(id), { recursive: true, force: true });
    }
  }
  console.log(`[store] loaded ${sites.size} active site(s)`);
}

module.exports = {
  load,
  sweep,
  get,
  create,
  update,
  remove,
  report,
  readContent,
  checkToken,
  countActiveByIp,
  get size() {
    return sites.size;
  },
};
