'use strict';
const config = require('./config');

class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    if (field) this.field = field;
  }
}

/** Kiểm tra và chuẩn hoá {html, css, js}. Ném HttpError nếu không hợp lệ. */
function validateContent(body) {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Dữ liệu không hợp lệ.');
  const out = {};
  for (const k of ['html', 'css', 'js']) {
    const v = body[k] ?? '';
    if (typeof v !== 'string') throw new HttpError(400, `Trường "${k}" phải là chuỗi.`);
    out[k] = v;
  }
  const size = Buffer.byteLength(out.html + out.css + out.js, 'utf8');
  if (size === 0 || !(out.html + out.css + out.js).trim()) throw new HttpError(400, 'Trang đang trống.');
  if (size > config.maxBytes) {
    throw new HttpError(413, `Trang quá lớn (${Math.ceil(size / 1024)} KB, tối đa ${config.maxBytes / 1024} KB).`);
  }

  const all = out.html + '\n' + out.js;
  // Chống phishing: không cho ô nhập mật khẩu (kể cả tạo bằng JS).
  if (/type\s*=\s*["']?password/i.test(all) || /\.type\s*=\s*["'`]password/i.test(all) || /["'`]type["'`]\s*,\s*["'`]password/i.test(all)) {
    throw new HttpError(400, 'Hostify không cho phép ô nhập mật khẩu (chống lừa đảo).');
  }
  return out;
}

module.exports = { validateContent, HttpError };
