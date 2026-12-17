import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';

/**
 * One consistent JSON error format for the whole API:
 * {
 *   "error": {
 *     "status": 400,
 *     "code": "VALIDATION_ERROR",
 *     "message": "Request validation failed",
 *     "details": [ { "path": "body.email", "message": "Invalid email" } ],
 *     "correlationId": "4b1f...",
 *     "timestamp": "2026-..."
 *   }
 * }
 */
export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong';
  let details;

  if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err instanceof ZodError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message, code: i.code }));
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body is not valid JSON';
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body too large';
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Document validation failed';
    details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 404;
    code = 'NOT_FOUND';
    message = 'Resource not found';
  } else if (err?.code === 11000) {
    status = 409;
    code = 'DUPLICATE';
    message = 'A resource with the same unique value already exists';
    details = { fields: Object.keys(err.keyValue || {}).filter((k) => k !== 'tenantId') };
  }

  if (status >= 500) req.log?.error({ err }, 'unhandled error');

  res.status(status).json({
    error: {
      status,
      code,
      message,
      ...(details !== undefined && { details }),
      correlationId: req.id,
      timestamp: new Date().toISOString(),
    },
  });
}
