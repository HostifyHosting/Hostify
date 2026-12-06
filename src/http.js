'use strict';
// Tiện ích chung cho route: bắt lỗi async và trả lỗi dạng JSON.

/** Bọc handler async để lỗi chạy vào error handler của Express 4. */
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars
function jsonErrors(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[error]', req.method, req.originalUrl, err);
  let msg = err.message;
  if (err.type === 'entity.too.large') msg = 'Dữ liệu gửi lên quá lớn.';
  else if (err.type === 'entity.parse.failed') msg = 'Dữ liệu JSON không hợp lệ.';
  else if (status >= 500) msg = 'Lỗi máy chủ.';
  res.status(status).json(err.field ? { error: msg, field: err.field } : { error: msg });
}

module.exports = { ah, jsonErrors };
