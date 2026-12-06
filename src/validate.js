'use strict';

/** Error with an HTTP status, sent to the client as JSON { error, field? }. */
class HttpError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    if (field) this.field = field;
  }
}

module.exports = { HttpError };
