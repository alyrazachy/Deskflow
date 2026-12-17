import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { withTimeout } from '../utils/timeout.js';

mongoose.set('strictQuery', true);

export async function connectMongo(uri = env.MONGO_URI) {
  mongoose.connection.on('connected', () => logger.info('MongoDB connected'));
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('error', (err) => logger.error({ err: err.message }, 'MongoDB error'));
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  return mongoose.connection;
}

export async function pingMongo() {
  if (mongoose.connection.readyState !== 1) throw new Error('not connected');
  await withTimeout(mongoose.connection.db.admin().ping(), 1500, 'mongo ping');
  return true;
}

export async function disconnectMongo() {
  await mongoose.disconnect();
}
