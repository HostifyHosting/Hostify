'use strict';
const fs = require('fs');
const path = require('path');

// Nạp file .env đơn giản (KEY=VALUE) nếu có — tiện cho panel Pterodactyl không cho sửa biến.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const raw of fs.readFileSync(envFile, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n|\r/)) {
    const m = raw.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    const q = v[0];
    if ((q === '"' || q === "'") && v.endsWith(q) && v.length >= 2) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '').trim(); // bỏ comment cuối dòng khi không có ngoặc
    // Bỏ ký tự vô hình hay bị dính khi copy (zero-width, NBSP).
    v = v.replace(/[\u200B-\u200D\u2060\uFEFF\u00A0]/g, '');
    if (process.env[m[1]] === undefined || process.env[m[1]] === '') process.env[m[1]] = v;
  }
}

const num = (v, d) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

module.exports = {
  // Pterodactyl đặt SERVER_PORT cho port được cấp.
  port: num(process.env.SERVER_PORT || process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',
  // Origin công khai dùng để tạo link, ví dụ https://hostify.cc.cd (để trống = theo request).
  publicOrigin: (process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
  // Chỉ bật khi đứng sau reverse proxy (Cloudflare/nginx). "cloudflare" = dùng CF-Connecting-IP.
  trustProxy: process.env.TRUST_PROXY || '',
};

const root = path.join(__dirname, '..');
const list = (v) => (v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
Object.assign(module.exports, {
  root,
  dataRoot: path.resolve(process.env.DATA_ROOT || path.join(root, 'data')),
  // Domain gốc cho project: <slug>.PROJECTS_DOMAIN (vd hostify.ccwu.cc). Local: "localhost".
  projectsDomain: (process.env.PROJECTS_DOMAIN || 'localhost').toLowerCase().replace(/^\.+|\.+$/g, ''),
  // Domain gốc thêm (phân cách bằng dấu phẩy). Admin cũng thêm được trong trang Quản trị.
  extraDomains: list(process.env.PROJECTS_DOMAINS).map((d) => d.replace(/^\.+|\.+$/g, '')),
  // Giao thức + port hiển thị cho link project (vd "https://" và "" trên Cloudflare).
  projectsScheme: process.env.PROJECTS_SCHEME || (process.env.PROJECTS_DOMAIN ? 'https' : 'http'),
  projectsPort: process.env.PROJECTS_PORT || '',
  adminEmails: list(process.env.ADMIN_EMAILS),
  allowSignup: process.env.ALLOW_SIGNUP !== '0',
  githubClientId: (process.env.GITHUB_CLIENT_ID || '').trim(),
  githubClientSecret: (process.env.GITHUB_CLIENT_SECRET || '').trim(),
  githubToken: process.env.GITHUB_TOKEN || '', // tuỳ chọn: tăng hạn mức tải repo công khai
  maxProjectsPerUser: num(process.env.MAX_PROJECTS_PER_USER, 50),
  maxDeployBytes: num(process.env.MAX_DEPLOY_MB, 300) * 1024 * 1024,
  maxDeployFiles: num(process.env.MAX_DEPLOY_FILES, 30000),
  // Repo GitHub được tải tối đa bấy nhiêu (đã nén); chỉ phần trong thư mục gốc mới tính vào MAX_DEPLOY_MB.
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
  // Build (npm install + npm run build) trên server.
  // BUILD_FOR: "auto" (mọi người nếu sandbox chạy được, không thì chỉ admin + tài khoản được cho phép),
  // "trusted" (luôn chỉ admin + tài khoản được cho phép), "all" (mọi người, kể cả khi không có sandbox), "off".
  buildFor: (process.env.BUILD_FOR || 'auto').toLowerCase(),
  // BUILD_SANDBOX: "auto" (dùng proot nếu qua được bài tự kiểm tra) hoặc "off".
  buildSandbox: (process.env.BUILD_SANDBOX || 'auto').toLowerCase(),
  buildTimeoutMs: num(process.env.BUILD_TIMEOUT_MINUTES, 15) * 60 * 1000,
  buildMemoryMb: num(process.env.BUILD_MEMORY_MB, 2048),
  kvQuotaBytes: num(process.env.KV_QUOTA_MB, 200) * 1024 * 1024,
});

