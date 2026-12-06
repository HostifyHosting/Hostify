'use strict';
const fs = require('fs');
const path = require('path');

// Nạp file .env đơn giản (KEY=VALUE) nếu có — tiện cho panel Pterodactyl không cho sửa biến.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const num = (v, d) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

module.exports = {
  // Pterodactyl đặt SERVER_PORT cho port được cấp.
  port: num(process.env.SERVER_PORT || process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',
  ttlMs: num(process.env.TTL_MINUTES, 20) * 60 * 1000,
  maxBytes: num(process.env.MAX_KB, 200) * 1024,
  maxPerIpActive: num(process.env.MAX_PER_IP_ACTIVE, 3),
  createLimit: num(process.env.CREATE_LIMIT, 5),
  createWindowMs: num(process.env.CREATE_WINDOW_MINUTES, 10) * 60 * 1000,
  maxTotalActive: num(process.env.MAX_TOTAL_ACTIVE, 500),
  reportThreshold: num(process.env.REPORT_THRESHOLD, 3),
  // Origin công khai dùng để tạo link, ví dụ https://hostify.example.com (để trống = theo request).
  publicOrigin: (process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
  // Nếu có domain riêng cho trang người dùng, ví dụ https://s.example.com
  siteOrigin: (process.env.SITE_ORIGIN || '').replace(/\/+$/, ''),
  // Chỉ bật khi đứng sau reverse proxy (Cloudflare/nginx). "cloudflare" = dùng CF-Connecting-IP.
  trustProxy: process.env.TRUST_PROXY || '',
  dataDir: path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data', 'sites')),
};

const root = path.join(__dirname, '..');
const list = (v) => (v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
Object.assign(module.exports, {
  root,
  dataRoot: path.resolve(process.env.DATA_ROOT || path.join(root, 'data')),
  // Domain gốc cho project: <slug>.PROJECTS_DOMAIN (vd hostify.ccwu.cc). Local: "localhost".
  projectsDomain: (process.env.PROJECTS_DOMAIN || 'localhost').toLowerCase().replace(/^\.+|\.+$/g, ''),
  // Giao thức + port hiển thị cho link project (vd "https://" và "" trên Cloudflare).
  projectsScheme: process.env.PROJECTS_SCHEME || (process.env.PROJECTS_DOMAIN ? 'https' : 'http'),
  projectsPort: process.env.PROJECTS_PORT || '',
  adminEmails: list(process.env.ADMIN_EMAILS),
  allowSignup: process.env.ALLOW_SIGNUP !== '0',
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  githubToken: process.env.GITHUB_TOKEN || '', // tuỳ chọn: tăng hạn mức tải repo công khai
  maxProjectsPerUser: num(process.env.MAX_PROJECTS_PER_USER, 5),
  maxDeployBytes: num(process.env.MAX_DEPLOY_MB, 50) * 1024 * 1024,
  maxDeployFiles: num(process.env.MAX_DEPLOY_FILES, 5000),
  // Repo GitHub được tải tối đa bấy nhiêu (đã nén); chỉ phần trong thư mục gốc mới tính vào MAX_DEPLOY_MB.
  maxRepoDownloadBytes: num(process.env.MAX_REPO_DOWNLOAD_MB, 500) * 1024 * 1024,
  keepDeployments: num(process.env.KEEP_DEPLOYMENTS, 10),
  fnTimeoutMs: num(process.env.FN_TIMEOUT_SECONDS, 10) * 1000,
  fnMaxTimeoutMs: num(process.env.FN_MAX_TIMEOUT_SECONDS, 30) * 1000,
  fnMemoryMb: num(process.env.FN_MEMORY_MB, 64),
  fnConcurrency: num(process.env.FN_CONCURRENCY, 8),
  fnPerProjectConcurrency: num(process.env.FN_PROJECT_CONCURRENCY, 4),
  fnRatePerMinute: num(process.env.FN_RATE_PER_MINUTE, 120),
  fnFetchLimit: num(process.env.FN_FETCH_LIMIT, 20),
  kvQuotaBytes: num(process.env.KV_QUOTA_MB, 10) * 1024 * 1024,
});

// Cho phép fetch/XHR/WebSocket từ trang người dùng (mặc định chặn để chống gửi dữ liệu ra ngoài).
module.exports.allowConnect = process.env.ALLOW_CONNECT === '1';
