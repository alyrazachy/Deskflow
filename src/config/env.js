import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => v === true || String(v).toLowerCase() === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.string().default('info'),
  CORS_ORIGIN: z.string().default('*'),
  // Express 'trust proxy' setting: 'loopback' locally, 1 behind one proxy (Render, Railway...)
  TRUST_PROXY: z.string().default('loopback'),

  MONGO_URI: z.string().default('mongodb://localhost:27017/deskflow'),

  REDIS_URL: z.string().default('redis://localhost:6379'),
  CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  REDIS_COMMAND_TIMEOUT_MS: z.coerce.number().int().positive().default(500),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  LOGIN_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),

  // set to false on hosts without Kafka (e.g. a free Render deployment) - the API then runs without events
  KAFKA_ENABLED: bool.default(true),
  KAFKA_BROKERS: z.string().default('localhost:9092'),
  KAFKA_CLIENT_ID: z.string().default('deskflow-api'),
  KAFKA_TOPIC_EVENTS: z.string().default('ticket.events'),
  KAFKA_TOPIC_DLQ: z.string().default('ticket.events.dlq'),

  JWT_ACCESS_SECRET: z.string().min(16).default('change-me-access-secret-at-least-32-characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  SOCKET_TOKEN_TTL: z.string().default('2m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

  FAIL_NOTIFY: bool.default(false),
  NOTIFY_MAX_RETRIES: z.coerce.number().int().min(0).default(3),
  NOTIFY_BACKOFF_MS: z.coerce.number().int().min(0).default(500),

  BASE_URL: z.string().default('http://localhost:3000'),
  SEED_PASSWORD: z.string().default('Password123!'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = Object.freeze({
  ...parsed.data,
  kafkaBrokers: parsed.data.KAFKA_BROKERS.split(',').map((b) => b.trim()).filter(Boolean),
});
