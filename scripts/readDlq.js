/**
 * Prints every message in the dead-letter topic ticket.events.dlq (from the beginning)
 * using a throw-away consumer group, then exits after 5 s without new messages.
 *
 *   npm run dlq:read
 */
import { createKafka, TOPICS } from '../src/kafka/kafka.js';

const kafka = createKafka('deskflow-dlq-reader');
const consumer = kafka.consumer({ groupId: `dlq-reader-${Date.now()}` });
let count = 0;
let idleTimer;

const stop = async () => {
  await consumer.disconnect();
  console.log(`\n${count} message(s) in ${TOPICS.dlq}`);
  process.exit(0);
};
const resetIdle = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(stop, 5000);
};

await consumer.connect();
await consumer.subscribe({ topic: TOPICS.dlq, fromBeginning: true });
console.log(`Reading ${TOPICS.dlq} ...`);
resetIdle();
await consumer.run({
  eachMessage: async ({ partition, message }) => {
    count++;
    resetIdle();
    const headers = Object.fromEntries(Object.entries(message.headers || {}).map(([k, v]) => [k, v?.toString()]));
    console.log(`\n--- DLQ message partition=${partition} offset=${message.offset} key=${message.key?.toString()} ---`);
    console.log('headers:', headers);
    console.log(JSON.stringify(JSON.parse(message.value.toString()), null, 2));
  },
});
