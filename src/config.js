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
  // Origin công khai dùng để tạo link, ví dụ https://goonline.example.com (để trống = theo request).
  publicOrigin: (process.env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
  // Nếu có domain riêng cho trang người dùng, ví dụ https://s.example.com
  siteOrigin: (process.env.SITE_ORIGIN || '').replace(/\/+$/, ''),
  // Chỉ bật khi đứng sau reverse proxy (Cloudflare/nginx). "cloudflare" = dùng CF-Connecting-IP.
  trustProxy: process.env.TRUST_PROXY || '',
  dataDir: path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data', 'sites')),
};
// Cho phép fetch/XHR/WebSocket từ trang người dùng (mặc định chặn để chống gửi dữ liệu ra ngoài).
module.exports.allowConnect = process.env.ALLOW_CONNECT === '1';
