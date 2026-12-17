import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiV1 } from './routes/index.js';
import healthRoutes from './routes/health.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  const tp = env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(tp) ? Number(tp) : tp === 'true' ? true : tp);

  app.use(requestLogger); // correlation id + structured log line for every request
  app.use(
    helmet({
      // the socket test page is served over plain http on localhost
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
      strictTransportSecurity: env.NODE_ENV === 'production',
    })
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','),
      exposedHeaders: ['X-Cache', 'X-Correlation-Id', 'Retry-After', 'X-RateLimit-Limit', 'X-RateLimit-Remaining'],
    })
  );
  app.use(express.json({ limit: '100kb' }));

  // minimal HTML/JS page used to test the sockets (http://localhost:3000/socket-test.html)
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use('/health', healthRoutes);
  app.use('/api/v1', apiV1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
