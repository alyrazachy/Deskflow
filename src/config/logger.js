import pino from 'pino';
import { env } from './env.js';

/**
 * Structured JSON logger shared by the API and the consumers.
 * Every log line is one JSON object, so it can be shipped to any log store.
 * For human-readable output during development:  npm start | npx pino-pretty
 */
function serviceName() {
  if (process.env.SERVICE_NAME) return process.env.SERVICE_NAME;
  const entry = process.argv[1] || '';
  if (entry.includes('notification')) return 'notification-service';
  if (entry.includes('audit')) return 'audit-service';
  if (entry.includes('scripts')) return 'deskflow-script';
  return 'deskflow-api';
}

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: serviceName(), pid: process.pid },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.refreshToken',
      '*.accessToken',
    ],
    censor: '[REDACTED]',
  },
});

export const childLogger = (bindings) => logger.child(bindings);
