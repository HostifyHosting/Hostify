'use strict';
// Accounts and sessions. Passwords are hashed with scrypt; the session cookie holds a random token
// and the database only stores its SHA-256.
const crypto = require('crypto');
const { promisify } = require('util');
const config = require('./config');
const { get, run, all, newId, sha256 } = require('./db');
const { HttpError } = require('./validate');
const { clientIp } = require('./ip');

const scrypt = promisify(crypto.scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const COOKIE = 'hostify_session';
const SESSION_MS = 30 * 24 * 3600 * 1000;

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw.normalize('NFKC'), salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${salt.toString('base64')}$${key.toString('base64')}`;
}
// Dummy hash so the check takes the same time even when the email does not exist.
let dummyHash = null;
hashPassword(crypto.randomBytes(12).toString('hex')).then((h) => { dummyHash = h; });

async function verifyPassword(pw, stored) {
  const parts = (stored || dummyHash || '').split('$');
  if (parts.length !== 4) return false;
  const key = await scrypt(String(pw).normalize('NFKC'), Buffer.from(parts[2], 'base64'), 32, { ...SCRYPT, N: Number(parts[1]) });
  const ok = crypto.timingSafeEqual(key, Buffer.from(parts[3], 'base64'));
  return Boolean(stored) && ok;
}

function validateEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new HttpError(400, 'Invalid email address.', 'email');
  return e;
}
function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.', 'password');
  if (pw.length > 200) throw new HttpError(400, 'Password is too long.', 'password');
  return pw;
}

const isAdmin = (u) => Boolean(u && u.email && config.adminEmails.includes(u.email));

function publicUser(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    github: u.github_login || null,
    hasPassword: Boolean(u.password_hash),
    admin: isAdmin(u),
    createdAt: u.created_at,
  };
}

// ---- Sessions ----
function isSecure(req) {
  return req.secure || (config.publicOrigin || '').startsWith('https:');
}
function setCookie(res, req, token, maxAgeMs) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${Math.floor(maxAgeMs / 1000)}`];
  if (isSecure(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}
function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
  }
  return '';
}

function createSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  run(
    'INSERT INTO sessions (token_hash, user_id, created_at, last_seen, expires_at, user_agent, ip_hash) VALUES (?,?,?,?,?,?,?)',
    sha256(token), userId, now, now, now + SESSION_MS, String(req.get('user-agent') || '').slice(0, 200), sha256(clientIp(req)).slice(0, 16),
  );
  setCookie(res, req, token, SESSION_MS);
}

function destroySession(req, res) {
  const token = readCookie(req);
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
  setCookie(res, req, '', 0);
}

/** Attach req.user (if any) and extend the sliding session. */
function loadUser(req, res, next) {
  req.user = null;
  const token = readCookie(req);
  if (!token || token.length > 100) return next();
  const h = sha256(token);
  const row = get(
    'SELECT s.expires_at, s.last_seen, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?', h,
  );
  const now = Date.now();
  if (!row || row.expires_at < now || row.disabled) {
    if (row) run('DELETE FROM sessions WHERE token_hash = ?', h);
    return next();
  }
  req.user = row;
  req.sessionHash = h;
  // Extend at most once an hour to save database writes.
  if (now - row.last_seen > 3600 * 1000) {
    run('UPDATE sessions SET last_seen = ?, expires_at = ? WHERE token_hash = ?', now, now + SESSION_MS, h);
    setCookie(res, req, token, SESSION_MS);
  }
  next();
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  next();
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Admins only.' });
  next();
}

/**
 * CSRF protection for state-changing requests: SameSite=Lax cookie + Origin must match the host
 * (browsers always send Origin for POST/PUT/DELETE fetches).
 */
function csrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const allowed = new Set([req.get('host')]);
  if (config.publicOrigin) allowed.add(new URL(config.publicOrigin).host);
  let ok = false;
  try { ok = Boolean(origin) && allowed.has(new URL(origin).host); } catch { ok = false; }
  if (!ok) return res.status(403).json({ error: 'Request blocked (CSRF).' });
  next();
}

function sessionsOf(userId, currentHash) {
  return all('SELECT token_hash, created_at, last_seen, user_agent FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen DESC', userId, Date.now())
    .map((s) => ({ id: s.token_hash.slice(0, 16), current: s.token_hash === currentHash, createdAt: s.created_at, lastSeen: s.last_seen, userAgent: s.user_agent }));
}

// Current Terms + Privacy version. Change it when the content changes and users must accept again.
const TERMS_VERSION = '2026-12-06';

function createUser({ email, name, passwordHash, githubId, githubLogin, githubToken }) {
  const id = newId(12);
  const now = Date.now();
  run(
    'INSERT INTO users (id, email, name, password_hash, github_id, github_login, github_token, created_at, terms_version, terms_accepted_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id, email || null, name || '', passwordHash || null, githubId || null, githubLogin || null, githubToken || null, now, TERMS_VERSION, now,
  );
  return get('SELECT * FROM users WHERE id = ?', id);
}

function acceptTerms(userId) {
  run('UPDATE users SET terms_version = ?, terms_accepted_at = ? WHERE id = ?', TERMS_VERSION, Date.now(), userId);
}

setInterval(() => run('DELETE FROM sessions WHERE expires_at < ?', Date.now()), 3600 * 1000).unref();

module.exports = {
  hashPassword, verifyPassword, validateEmail, validatePassword, publicUser, isAdmin,
  createSession, destroySession, loadUser, requireUser, requireAdmin, csrf, sessionsOf, createUser, acceptTerms, TERMS_VERSION,
};
