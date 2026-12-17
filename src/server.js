import http from 'node:http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { connectMongo, disconnectMongo } from './db/mongo.js';
import { connectRedis, disconnectRedis } from './db/redis.js';
import { connectProducer, disconnectProducer } from './kafka/producer.js';
import { createSocketServer } from './sockets/index.js';

async function main() {
  // MongoDB is the only hard dependency: without it we refuse to start.
  await connectMongo();
  // Redis and Kafka connect in the background; the API works (degraded) without them.
  connectRedis();
  connectProducer();

  const app = createApp();
  const server = http.createServer(app);
  const io = createSocketServer(server);

  server.listen(env.PORT, () => {
    logger.info(`DeskFlow API listening on http://localhost:${env.PORT} (socket test page: /socket-test.html)`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    // tell clients to reconnect (they will re-sync with sync:state after the restart)
    io.close();
    server.close();
    await Promise.allSettled([disconnectProducer(), disconnectRedis(), disconnectMongo()]);
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandledRejection'));

main().catch((err) => {
  logger.fatal({ err: err.message }, 'failed to start - is MongoDB running? (docker compose up -d)');
  process.exit(1);
});
