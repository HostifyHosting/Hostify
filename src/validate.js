'use strict';

/** Lỗi có mã HTTP, trả về cho client dạng JSON { error, field? }. */
class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    if (field) this.field = field;
  }
}

module.exports = { HttpError };
