'use strict';
const fs = require('fs');
const path = require('path');

// Load a simple .env file (KEY=VALUE) if present, for hosts that do not let you set variables.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const raw of fs.readFileSync(envFile, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n|\r/)) {
    const m = raw.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    const q = v[0];
    if ((q === '"' || q === "'") && v.endsWith(q) && v.length >= 2) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '').trim(); // strip trailing comments on unquoted values
    // Strip invisible characters that sneak in when copy-pasting (zero-width, NBSP).
    v = v.replace(/[\u200B-\u200D\u2060\uFEFF\u00A0]/g, '');
    if (process.env[m[1]] === undefined || process.env[m[1]] === '') process.env[m[1]] = v;
  }
}

const num = (v, d) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

module.exports = {
  // Pterodactyl-style hosts set SERVER_PORT to the assigned port.
  port: num(process.env.SERVER_PORT || process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',
  // Public origin used for links, e.g. https://hostify.example.com (empty = from the request).
  publicOrigin: (process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
  // Only set behind a reverse proxy (Cloudflare/nginx). "cloudflare" = use CF-Connecting-IP.
  trustProxy: process.env.TRUST_PROXY || '',
};

const root = path.join(__dirname, '..');
const list = (v) => (v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
Object.assign(module.exports, {
  root,
  dataRoot: path.resolve(process.env.DATA_ROOT || path.join(root, 'data')),
  // Base domain for projects: <slug>.PROJECTS_DOMAIN (e.g. example.com). Local: "localhost".
  projectsDomain: (process.env.PROJECTS_DOMAIN || 'localhost').toLowerCase().replace(/^\.+|\.+$/g, ''),
  // Extra base domains (comma-separated). Admins can also add them in the Admin page.
  extraDomains: list(process.env.PROJECTS_DOMAINS).map((d) => d.replace(/^\.+|\.+$/g, '')),
  // Scheme + port shown in project links (e.g. "https://" and "" behind Cloudflare).
  projectsScheme: process.env.PROJECTS_SCHEME || (process.env.PROJECTS_DOMAIN ? 'https' : 'http'),
  projectsPort: process.env.PROJECTS_PORT || '',
  adminEmails: list(process.env.ADMIN_EMAILS),
  allowSignup: process.env.ALLOW_SIGNUP !== '0',
  githubClientId: (process.env.GITHUB_CLIENT_ID || '').trim(),
  githubClientSecret: (process.env.GITHUB_CLIENT_SECRET || '').trim(),
  githubToken: process.env.GITHUB_TOKEN || '', // optional: higher rate limit for public repo downloads
  maxProjectsPerUser: num(process.env.MAX_PROJECTS_PER_USER, 50),
  maxDeployBytes: num(process.env.MAX_DEPLOY_MB, 300) * 1024 * 1024,
  maxDeployFiles: num(process.env.MAX_DEPLOY_FILES, 30000),
  // Max compressed GitHub download; only the root directory counts toward MAX_DEPLOY_MB.
  maxRepoDownloadBytes: num(process.env.MAX_REPO_DOWNLOAD_MB, 1000) * 1024 * 1024,
  keepDeployments: num(process.env.KEEP_DEPLOYMENTS, 10),
  fnTimeoutMs: num(process.env.FN_TIMEOUT_SECONDS, 30) * 1000,
  fnMaxTimeoutMs: num(process.env.FN_MAX_TIMEOUT_SECONDS, 120) * 1000,
  fnMemoryMb: num(process.env.FN_MEMORY_MB, 256),
  fnConcurrency: num(process.env.FN_CONCURRENCY, 16),
  fnPerProjectConcurrency: num(process.env.FN_PROJECT_CONCURRENCY, 8),
  fnRatePerMinute: num(process.env.FN_RATE_PER_MINUTE, 1000),
  fnFetchLimit: num(process.env.FN_FETCH_LIMIT, 100),
  fnBodyBytes: num(process.env.FN_BODY_MB, 10) * 1024 * 1024,
  deploysPerHour: num(process.env.DEPLOYS_PER_HOUR, 120),
  maxEnvVars: num(process.env.MAX_ENV_VARS, 300),
  // Builds (npm install + npm run build).
  // BUILD_FOR: "auto" (everyone when the sandbox works, otherwise admins + allowed accounts),
  // "trusted" (always admins + allowed accounts only), "all" (everyone, even without the sandbox), "off".
  buildFor: (process.env.BUILD_FOR || 'auto').toLowerCase(),
  // BUILD_SANDBOX: "auto" (use proot if it passes the startup self-test) or "off".
  buildSandbox: (process.env.BUILD_SANDBOX || 'auto').toLowerCase(),
  buildTimeoutMs: num(process.env.BUILD_TIMEOUT_MINUTES, 15) * 60 * 1000,
  buildMemoryMb: num(process.env.BUILD_MEMORY_MB, 2048),
  kvQuotaBytes: num(process.env.KV_QUOTA_MB, 200) * 1024 * 1024,
});

