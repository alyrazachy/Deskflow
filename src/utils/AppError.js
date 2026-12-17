export class AppError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} code   machine-readable error code (e.g. TICKET_NOT_FOUND)
   * @param {string} message human-readable message
   * @param {object} [details] optional extra info (validation issues, allowed transitions...)
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new AppError(400, 'BAD_REQUEST', msg, details);
export const unauthorized = (msg = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', msg);
export const forbidden = (msg = 'You do not have permission to perform this action') =>
  new AppError(403, 'FORBIDDEN', msg);
export const notFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found`);
export const conflict = (msg, details, code = 'CONFLICT') => new AppError(409, code, msg, details);
