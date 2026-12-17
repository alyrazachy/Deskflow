import { Kafka, logLevel, Partitioners } from 'kafkajs';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { withTimeout } from '../utils/timeout.js';

/** Map kafkajs internal logs onto our structured logger (warn and above only). */
const kafkaLogCreator = () => ({ level, log }) => {
  const { message, ...extra } = log;
  if (level === logLevel.ERROR) logger.debug({ kafka: extra }, `kafkajs: ${message}`);
  else if (level === logLevel.WARN) logger.debug({ kafka: extra }, `kafkajs: ${message}`);
};

export function createKafka(clientId = env.KAFKA_CLIENT_ID) {
  return new Kafka({
    clientId,
    brokers: env.kafkaBrokers,
    connectionTimeout: 2000,
    requestTimeout: 5000,
    retry: { initialRetryTime: 300, retries: 3 },
    logLevel: logLevel.WARN,
    logCreator: kafkaLogCreator,
  });
}

export const kafka = createKafka();

export const TOPICS = {
  events: env.KAFKA_TOPIC_EVENTS,
  dlq: env.KAFKA_TOPIC_DLQ,
};

/** Create the topics if they do not exist (idempotent). docker-compose also does this. */
export async function ensureTopics(k = kafka) {
  const admin = k.admin();
  await withTimeout(admin.connect(), 5000, 'kafka admin connect');
  try {
    const existing = await admin.listTopics();
    const toCreate = [
      { topic: TOPICS.events, numPartitions: 3, replicationFactor: 1 },
      { topic: TOPICS.dlq, numPartitions: 1, replicationFactor: 1 },
    ].filter((t) => !existing.includes(t.topic));
    if (toCreate.length) {
      await admin.createTopics({ topics: toCreate, waitForLeaders: true });
      logger.info({ topics: toCreate.map((t) => t.topic) }, 'Kafka topics created');
    }
  } finally {
    await admin.disconnect().catch(() => {});
  }
}

/** Producer with the default partitioner: messages with the same key go to the same partition. */
export function createProducer(k = kafka) {
  return k.producer({
    createPartitioner: Partitioners.DefaultPartitioner,
    allowAutoTopicCreation: false,
    retry: { retries: 2 },
  });
}
