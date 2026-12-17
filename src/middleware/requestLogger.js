import { randomUUID } from 'node:crypto';
import pinoHttpModule from 'pino-http';
import { logger } from '../config/logger.js';

const pinoHttp = pinoHttpModule.pinoHttp ?? pinoHttpModule;
const HEADER = 'x-correlation-id';

/**
 * Structured request logging with a correlation id.
 * The id is taken from an incoming X-Correlation-Id header (so a caller can trace
 * a request across services) or generated, echoed back in the response header,
 * attached to every log line of that request (req.log) and to every error body.
 */
export const requestLogger = pinoHttp({
  logger,
  genReqId(req, res) {
    const incoming = req.headers[HEADER];
    const id = typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Correlation-Id', id);
    return id;
  },
  customAttributeKeys: { reqId: 'correlationId' },
  customProps: (req) => ({
    tenantId: req.auth?.tenantId,
    userId: req.auth?.userId,
  }),
  customLogLevel(_req, res, err) {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  customSuccessMessage: (req, res, time) => `${req.method} ${req.originalUrl} ${res.statusCode} ${Math.round(time)}ms`,
  customErrorMessage: (req, res) => `${req.method} ${req.originalUrl} ${res.statusCode}`,
  serializers: {
    req: (req) => ({ method: req.method, url: req.url, ip: req.remoteAddress }),
    res: (res) => ({ statusCode: res.statusCode, cache: res.headers?.['x-cache'] }),
  },
  autoLogging: { ignore: (req) => req.url === '/health/live' },
});
