'use strict';
// Shared route helpers: catch async errors and return them as JSON.

/** Wrap an async handler so errors reach the Express 4 error handler. */
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars
function jsonErrors(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[error]', req.method, req.originalUrl, err);
  let msg = err.message;
  if (err.type === 'entity.too.large') msg = 'Request body too large.';
  else if (err.type === 'entity.parse.failed') msg = 'Invalid JSON.';
  else if (status >= 500) msg = 'Server error.';
  res.status(status).json(err.field ? { error: msg, field: err.field } : { error: msg });
}

module.exports = { ah, jsonErrors };
