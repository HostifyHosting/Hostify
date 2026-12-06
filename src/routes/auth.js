'use strict';
const crypto = require('crypto');
const express = require('express');
const config = require('../config');
const { get, run, encrypt } = require('../db');
const auth = require('../auth');
const { HttpError } = require('../validate');
const { clientIp, createLimiter } = require('../ip');
const { ah } = require('../http');
const projects = require('../projects');

const router = express.Router();
const loginLimiter = createLimiter({ limit: 10, windowMs: 15 * 60 * 1000 });
const signupLimiter = createLimiter({ limit: 5, windowMs: 60 * 60 * 1000 });

function limited(limiter, key, res) {
  const wait = limiter.hit(key);
  if (wait) {
    res.set('Retry-After', String(wait));
    throw new HttpError(429, `Too many attempts. Wait ${Math.ceil(wait / 60)} min and try again.`);
  }
}

router.get('/me', (req, res) => {
  res.json({
    user: req.user ? auth.publicUser(req.user) : null,
    github: Boolean(config.githubClientId),
    signup: config.allowSignup,
    domain: config.projectsDomain,
    domains: require('../domains').list(),
    canBuild: req.user ? require('../deploy').canBuild({ user_id: req.user.id }) : false,
    limits: {
      projects: config.maxProjectsPerUser,
      deployMb: Math.round(config.maxDeployBytes / 1048576),
      fnTimeout: config.fnTimeoutMs / 1000,
      fnMaxTimeout: config.fnMaxTimeoutMs / 1000,
      fnMemoryMb: config.fnMemoryMb,
      kvMb: Math.round(config.kvQuotaBytes / 1048576),
      buildMinutes: config.buildTimeoutMs / 60000,
    },
  });
});

router.post('/signup', ah(async (req, res) => {
  if (!config.allowSignup) throw new HttpError(403, 'Sign-ups are closed.');
  const email = auth.validateEmail(req.body.email);
  const password = auth.validatePassword(req.body.password);
  const name = String(req.body.name || '').trim().slice(0, 60);
  if (req.body.acceptTerms !== true) throw new HttpError(400, 'You need to accept the Terms of Service and Privacy Policy.', 'terms');
  limited(signupLimiter, clientIp(req), res);
  if (get('SELECT 1 FROM users WHERE email = ?', email)) throw new HttpError(409, 'That email already has an account. Please sign in.', 'email');
  const user = auth.createUser({ email, name, passwordHash: await auth.hashPassword(password) });
  auth.createSession(req, res, user.id);
  res.status(201).json({ user: auth.publicUser(user) });
}));

router.post('/login', ah(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  limited(loginLimiter, clientIp(req) + '|' + email, res);
  const user = get('SELECT * FROM users WHERE email = ?', email);
  const ok = await auth.verifyPassword(password, user && user.password_hash);
  if (!ok || !user) throw new HttpError(401, 'Wrong email or password.');
  if (user.disabled) throw new HttpError(403, 'This account is suspended.');
  if (req.body.acceptTerms === true) auth.acceptTerms(user.id);
  else if (user.terms_version !== auth.TERMS_VERSION) throw new HttpError(400, 'You need to accept the Terms of Service and Privacy Policy.', 'terms');
  auth.createSession(req, res, user.id);
  res.json({ user: auth.publicUser(user) });
}));

// Sign out of the current session.
router.post('/logout', (req, res) => {
  auth.destroySession(req, res);
  res.json({ ok: true });
});

// Sign out of every device (optionally keeping the current session).
router.post('/logout-all', auth.requireUser, (req, res) => {
  if (req.body && req.body.keepCurrent) run('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?', req.user.id, req.sessionHash);
  else { run('DELETE FROM sessions WHERE user_id = ?', req.user.id); auth.destroySession(req, res); }
  res.json({ ok: true });
});

router.get('/sessions', auth.requireUser, (req, res) => {
  res.json({ sessions: auth.sessionsOf(req.user.id, req.sessionHash) });
});

router.patch('/me', auth.requireUser, ah(async (req, res) => {
  const { name, email } = req.body;
  if (typeof name === 'string') run('UPDATE users SET name = ? WHERE id = ?', name.trim().slice(0, 60), req.user.id);
  if (typeof email === 'string' && email.trim().toLowerCase() !== req.user.email) {
    const e = auth.validateEmail(email);
    if (get('SELECT 1 FROM users WHERE email = ? AND id != ?', e, req.user.id)) throw new HttpError(409, 'That email is already in use.', 'email');
    run('UPDATE users SET email = ? WHERE id = ?', e, req.user.id);
  }
  res.json({ user: auth.publicUser(get('SELECT * FROM users WHERE id = ?', req.user.id)) });
}));

router.post('/password', auth.requireUser, ah(async (req, res) => {
  const { current, next } = req.body;
  limited(loginLimiter, clientIp(req) + '|pw|' + req.user.id, res);
  if (req.user.password_hash && !(await auth.verifyPassword(String(current || ''), req.user.password_hash))) {
    throw new HttpError(400, 'Current password is wrong.', 'current');
  }
  auth.validatePassword(next);
  run('UPDATE users SET password_hash = ? WHERE id = ?', await auth.hashPassword(next), req.user.id);
  // Changing the password signs out other devices.
  run('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?', req.user.id, req.sessionHash);
  res.json({ ok: true });
}));

router.delete('/me', auth.requireUser, ah(async (req, res) => {
  if (req.user.password_hash && !(await auth.verifyPassword(String(req.body.password || ''), req.user.password_hash))) {
    throw new HttpError(400, 'Wrong password.', 'password');
  }
  projects.deleteAllOfUser(req.user.id);
  run('DELETE FROM users WHERE id = ?', req.user.id);
  auth.destroySession(req, res);
  res.json({ ok: true });
}));

router.delete('/github', auth.requireUser, (req, res) => {
  if (!req.user.password_hash) throw new HttpError(400, 'Set a password before unlinking GitHub, or you will not be able to sign in again.');
  run('UPDATE users SET github_id = NULL, github_login = NULL, github_token = NULL WHERE id = ?', req.user.id);
  res.json({ ok: true });
});

// ---- GitHub OAuth (optional, needs GITHUB_CLIENT_ID/SECRET) ----
const oauth = express.Router();
const STATE_COOKIE = 'hostify_oauth';

function origin(req) {
  return config.publicOrigin || `${req.protocol}://${req.get('host')}`;
}

oauth.get('/github', (req, res) => {
  if (!config.githubClientId) return res.redirect('/login?error=github_off');
  const accepted = req.query.accept === '1';
  if (!req.user && !accepted) return res.redirect('/login?error=terms');
  const state = crypto.randomBytes(16).toString('base64url') + (accepted ? '.t' : '');
  const secure = origin(req).startsWith('https:') ? '; Secure' : '';
  res.append('Set-Cookie', `${STATE_COOKIE}=${state}; Path=/auth; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
  const u = new URL('https://github.com/login/oauth/authorize');
  u.searchParams.set('client_id', config.githubClientId);
  u.searchParams.set('redirect_uri', origin(req) + '/auth/github/callback');
  u.searchParams.set('scope', 'read:user user:email repo admin:repo_hook');
  u.searchParams.set('state', state);
  res.redirect(u.toString());
});

oauth.get('/github/callback', ah(async (req, res) => {
  const cookie = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(STATE_COOKIE + '='));
  const expected = cookie ? cookie.slice(STATE_COOKIE.length + 1) : '';
  res.append('Set-Cookie', `${STATE_COOKIE}=; Path=/auth; HttpOnly; SameSite=Lax; Max-Age=0`);
  const state = String(req.query.state || '');
  if (!expected || state.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expected))) {
    return res.redirect('/login?error=github_state');
  }
  // The user clicked Cancel on GitHub.
  if (req.query.error) {
    console.warn('[oauth] GitHub returned an error:', req.query.error, req.query.error_description || '');
    return res.redirect('/login?error=' + (req.query.error === 'access_denied' ? 'github_cancel' : 'github_denied'));
  }
  let tokenRes;
  try {
    tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'hostify' },
      body: JSON.stringify({ client_id: config.githubClientId, client_secret: config.githubClientSecret, code: String(req.query.code || ''), redirect_uri: origin(req) + '/auth/github/callback' }),
      signal: AbortSignal.timeout(15000),
    }).then((r) => r.json());
  } catch (e) {
    console.warn('[oauth] Could not reach github.com:', e.message);
    return res.redirect('/login?error=github_network');
  }
  if (!tokenRes.access_token) {
    console.warn('[oauth] Exchanging the code for a token failed:', tokenRes.error, tokenRes.error_description || '');
    const map = { incorrect_client_credentials: 'github_secret', redirect_uri_mismatch: 'github_redirect', bad_verification_code: 'github_code' };
    return res.redirect('/login?error=' + (map[tokenRes.error] || 'github_denied'));
  }
  const gh = (p) => fetch('https://api.github.com' + p, { headers: { authorization: `Bearer ${tokenRes.access_token}`, accept: 'application/vnd.github+json', 'user-agent': 'hostify' }, signal: AbortSignal.timeout(15000) }).then((r) => r.json());
  const profile = await gh('/user').catch((e) => ({ message: e.message }));
  if (!profile || !profile.id) {
    console.warn('[oauth] Could not read the GitHub profile:', profile && profile.message);
    return res.redirect('/login?error=github_profile');
  }
  const token = encrypt(tokenRes.access_token);

  // Already signed in → link GitHub to the current account.
  if (req.user) {
    const other = get('SELECT id FROM users WHERE github_id = ? AND id != ?', profile.id, req.user.id);
    if (other) return res.redirect('/dashboard/account?error=github_taken');
    run('UPDATE users SET github_id = ?, github_login = ?, github_token = ? WHERE id = ?', profile.id, profile.login, token, req.user.id);
    return res.redirect('/dashboard/account?linked=github');
  }

  if (!state.endsWith('.t')) return res.redirect('/login?error=terms');
  let user = get('SELECT * FROM users WHERE github_id = ?', profile.id);
  if (user) {
    if (user.disabled) return res.redirect('/login?error=disabled');
    run('UPDATE users SET github_login = ?, github_token = ? WHERE id = ?', profile.login, token, user.id);
    auth.acceptTerms(user.id);
  } else {
    if (!config.allowSignup) return res.redirect('/login?error=signup_off');
    let email = null;
    const emails = await gh('/user/emails').catch(() => []);
    const primary = Array.isArray(emails) && emails.find((e) => e.primary && e.verified);
    if (primary) email = primary.email.toLowerCase();
    // Email already has a password account: never merge automatically (prevents takeover); sign in and link instead.
    if (email && get('SELECT 1 FROM users WHERE email = ?', email)) return res.redirect('/login?error=github_email_exists');
    user = auth.createUser({ email, name: profile.name || profile.login, githubId: profile.id, githubLogin: profile.login, githubToken: token });
  }
  auth.createSession(req, res, user.id);
  res.redirect('/dashboard');
}));

module.exports = { router, oauth };
