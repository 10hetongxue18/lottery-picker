'use strict';

class AppError extends Error {
  constructor(code, message, status = 500, details = null) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
    if (Error.captureStackTrace) Error.captureStackTrace(this, AppError);
  }
}

class ValidationError extends AppError {
  constructor(message, details) {
    super('VALIDATION_ERROR', message, 400, details);
  }
}

class NotFoundError extends AppError {
  constructor(message) {
    super('NOT_FOUND', message, 404);
  }
}

class DataSourceError extends AppError {
  constructor(message, details) {
    super('DATA_SOURCE_ERROR', message, 502, details);
  }
}

function toPublicError(err) {
  if (err instanceof AppError) {
    const out = { code: err.code, message: err.message };
    if (err.details) out.details = err.details;
    return out;
  }
  return { code: 'INTERNAL_ERROR', message: '服务内部错误' };
}

module.exports = { AppError, ValidationError, NotFoundError, DataSourceError, toPublicError };
