/**
 * Automated acceptance demonstration (the 7 checks of the assignment).
 *
 * Prerequisites (separate terminals):
 *   docker compose up -d && npm run seed
 *   npm start
 *   npm run consumer:notify
 *   npm run consumer:audit
 *
 *   npm run test:acceptance                 checks 1-6
 *   npm run test:acceptance -- --dlq        check 7 only (start consumer:notify with FAIL_NOTIFY=true first)
 *   npm run test:acceptance -- --no-docker  skip check 6 (stopping Redis with docker compose)
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { io } from 'socket.io-client';
import { request, login, BASE_URL, c } from './lib/http.js';
import { connectMongo } from '../src/db/mongo.js';
import { runUnscoped } from '../src/context/tenantContext.js';
import { ProcessedNotification } from '../src/models/index.js';
import { createKafka, TOPICS } from '../src/kafka/kafka.js';
import { sleep } from '../src/utils/timeout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const results = [];

function record(no, name, pass, evidence) {
  results.push({ no, check: name, result: pass === null ? 'SKIP' : pass ? 'PASS' : 'FAIL', evidence });
  const tag = pass === null ? c.yellow('SKIP') : pass ? c.green('PASS') : c.red('FAIL');
  console.log(`${tag}  (${no}) ${name}\n      ${c.dim(evidence)}`);
}

function connectSocket(label, token) {
  return new Promise((resolve, reject) => {
    const socket = io(BASE_URL, { auth: { token }, transports: ['websocket'], reconnection: false });
    const received = [];
    socket.onAny((event, data) => received.push({ event, data, at: Date.now() }));
    socket.on('connect', () => resolve({ label, socket, received }));
    socket.on('connect_error', (err) => reject(new Error(`${label} socket: ${err.message}`)));
  });
}

function waitForEvent(client, event, predicate = () => true, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const started = Date.now();
    const handler = (data) => {
      if (!predicate(data)) return;
      client.socket.off(event, handler);
      clearTimeout(timer);
      resolve({ data, ms: Date.now() - started });
    };
    const timer = setTimeout(() => {
      client.socket.off(event, handler);
      resolve(null);
    }, timeoutMs);
    client.socket.on(event, handler);
  });
}

async function waitFor(fn, timeoutMs = 10_000, every = 300) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await sleep(every);
  }
  return null;
}

const docker = (...a) => execFileSync('docker', ['compose', ...a], { cwd: ROOT, stdio: 'pipe' }).toString();

async function checkDlq() {
  const customer = await login('customer1@acme.test');
  const t = await request('POST', '/tickets', {
    token: customer.accessToken,
    body: { title: `DLQ demo ${new Date().toISOString()}`, description: 'This notification is forced to fail', priority: 'low' },
  });
  console.log(c.dim(`  created ticket ${t.body.id}; waiting for 3 retries + DLQ...`));

  const kafka = createKafka('acceptance-dlq-reader');
  const consumer = kafka.consumer({ groupId: `acceptance-dlq-${Date.now()}` });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPICS.dlq, fromBeginning: true });
  let found = null;
  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      const v = JSON.parse(message.value.toString());
      if (v.originalEvent?.ticketId === t.body.id) found = { partition, offset: message.offset, value: v };
    },
  });
  await waitFor(() => found, 25_000, 500);
  await consumer.disconnect();
  record(
    7,
    'With FAIL_NOTIFY=true a failed event ends up in ticket.events.dlq',
    Boolean(found),
    found
      ? `DLQ offset ${found.offset}: ${found.value.originalEvent.type} eventId=${found.value.originalEvent.eventId} attempts=${found.value.attempts} error="${found.value.error.message}"`
      : 'no DLQ message for the ticket - is consumer:notify running with FAIL_NOTIFY=true?'
  );
}

async function main() {
  console.log(c.bold(`\nDeskFlow acceptance test against ${BASE_URL}\n`));
  const live = await request('GET', '/health/live').catch(() => null);
  if (live?.status !== 200) throw new Error('API not reachable - run "npm start" first');

  if (args.has('--dlq')) {
    await checkDlq();
    return finish();
  }

  await connectMongo();
  const [acmeCustomer, acmeAgent, globexAgent, globexAdmin, acmeAdmin] = await Promise.all([
    login('customer1@acme.test'),
    login('agent1@acme.test'),
    login('agent1@globex.test'),
    login('admin@globex.test'),
    login('admin@acme.test'),
  ]);
  const [custSock, agentSock, globexSock] = await Promise.all([
    connectSocket('acme-customer', acmeCustomer.accessToken),
    connectSocket('acme-agent', acmeAgent.accessToken),
    connectSocket('globex-agent', globexAgent.accessToken),
  ]);
  console.log(c.dim('3 sockets connected: Acme customer, Acme agent, Globex agent\n'));

  // ---------------- (1) ticket:created reaches the Acme agent only ----------------
  const agentGets = waitForEvent(agentSock, 'ticket:created', () => true, 1000);
  const globexGets = waitForEvent(globexSock, 'ticket:created', () => true, 1500);
  const created = await request('POST', '/tickets', {
    token: acmeCustomer.accessToken,
    body: { title: 'Acceptance: printer on fire', description: 'Created by the acceptance test', priority: 'high' },
  });
  const ticketId = created.body.id;
  const [a1, g1] = await Promise.all([agentGets, globexGets]);
  record(
    1,
    'Customer creates ticket -> Acme agent receives ticket:created < 1s, Globex agent receives nothing',
    created.status === 201 && Boolean(a1) && a1.data.ticket.id === ticketId && !g1,
    `POST /tickets ${created.status}; Acme agent got it in ${a1 ? a1.ms + 'ms' : 'NEVER'}; Globex agent events: ${g1 ? 'RECEIVED (leak!)' : 'none'}`
  );

  // ---------------- (2) ticket:updated + exactly one email, replay ignored ----------------
  const customerGets = waitForEvent(custSock, 'ticket:updated', (d) => d.ticket.id === ticketId, 1500);
  const statusRes = await request('PATCH', `/tickets/${ticketId}/status`, { token: acmeAgent.accessToken, body: { status: 'in_progress' } });
  const u = await customerGets;
  const eventId = u?.data?.eventId;
  let evidence = `PATCH status ${statusRes.status}; customer ticket:updated ${u ? `in ${u.ms}ms` : 'NOT received'}`;
  let pass2 = statusRes.status === 200 && Boolean(u);

  if (eventId) {
    const sent = await waitFor(() => runUnscoped(() => ProcessedNotification.findOne({ eventId }).lean()), 10_000);
    if (!sent) {
      pass2 = false;
      evidence += '; no notification recorded - is "npm run consumer:notify" running (without FAIL_NOTIFY)?';
    } else {
      // re-send the very same event (same eventId) to Kafka
      const audit = await waitFor(async () => {
        const r = await request('GET', `/audit?ticketId=${ticketId}&type=ticket.status_changed`, { token: acmeAdmin.accessToken });
        return r.body?.data?.find((x) => x.eventId === eventId);
      }, 10_000);
      if (!audit) {
        pass2 = false;
        evidence += '; event not in audit log - is "npm run consumer:audit" running?';
      } else {
        const event = { eventId, type: audit.type, tenantId: audit.tenantId, ticketId: audit.ticketId, occurredAt: audit.occurredAt, payload: audit.payload };
        const producer = createKafka('acceptance-replay').producer();
        await producer.connect();
        await producer.send({ topic: TOPICS.events, messages: [{ key: ticketId, value: JSON.stringify(event) }] });
        await producer.disconnect();
        const after = await waitFor(async () => {
          const d = await runUnscoped(() => ProcessedNotification.findOne({ eventId }).lean());
          return d?.duplicatesIgnored >= 1 ? d : null;
        }, 10_000);
        const count = await runUnscoped(() => ProcessedNotification.countDocuments({ eventId }));
        pass2 = pass2 && count === 1 && Boolean(after);
        evidence += `; notification records for ${eventId}: ${count} (status ${sent.status}); replay -> duplicatesIgnored=${after?.duplicatesIgnored ?? 0}`;
      }
    }
  } else {
    pass2 = false;
  }
  record(2, 'Agent changes status -> customer gets ticket:updated, one email, replay does not send a second', pass2, evidence);

  // ---------------- (3) X-Cache MISS -> HIT -> MISS after update ----------------
  const q = `/tickets?status=in_progress&limit=10&page=1`;
  const r1 = await request('GET', q, { token: acmeAgent.accessToken });
  const r2 = await request('GET', q, { token: acmeAgent.accessToken });
  await request('PATCH', `/tickets/${ticketId}`, { token: acmeAgent.accessToken, body: { priority: 'medium' } });
  const r3 = await request('GET', q, { token: acmeAgent.accessToken });
  const xs = [r1, r2, r3].map((r) => r.headers.get('x-cache'));
  record(3, 'GET /tickets: X-Cache MISS, then HIT, then MISS after an update', xs.join(',') === 'MISS,HIT,MISS', `X-Cache sequence: ${xs.join(' -> ')}`);

  // ---------------- (4) cross-tenant read -> 404 ----------------
  const cross = await request('GET', `/tickets/${ticketId}`, { token: globexAdmin.accessToken });
  record(4, 'Globex admin requesting an Acme ticket id gets 404', cross.status === 404, `GET /tickets/${ticketId} as Globex admin -> ${cross.status} ${cross.body?.error?.code}`);

  // ---------------- (5) 6th login in a minute -> 429 ----------------
  const email = `ratelimit.${Date.now()}@acme.test`;
  const codes = [];
  let retryAfter = null;
  for (let i = 0; i < 6; i++) {
    const r = await request('POST', '/auth/login', { body: { email, password: 'WrongPassword1' } });
    codes.push(r.status);
    if (r.status === 429) retryAfter = r.headers.get('retry-after');
  }
  record(5, 'Sixth login attempt within a minute gets 429 (Retry-After)', codes[5] === 429 && codes.slice(0, 5).every((s) => s === 401) && Boolean(retryAfter), `statuses: ${codes.join(', ')}; Retry-After: ${retryAfter}s`);

  // ---------------- (6) Redis stopped -> 200 + degraded ----------------
  if (args.has('--no-docker')) {
    record(6, 'Redis stopped: API returns 200, /health/ready degraded', null, 'skipped (--no-docker): run "docker compose stop redis" and call the API manually');
  } else {
    try {
      docker('stop', 'redis');
      await sleep(1000);
      const t0 = Date.now();
      const list = await request('GET', '/tickets?limit=3', { token: acmeAgent.accessToken });
      const ms = Date.now() - t0;
      const ready = await request('GET', '/health/ready');
      record(
        6,
        'Redis stopped: API still returns 200 and /health/ready shows degraded',
        list.status === 200 && ready.status === 200 && ready.body.status === 'degraded',
        `GET /tickets -> ${list.status} in ${ms}ms (X-Cache ${list.headers.get('x-cache')}); /health/ready -> ${ready.status} "${ready.body.status}" (redis: ${ready.body.checks.redis.status})`
      );
    } catch (err) {
      record(6, 'Redis stopped: API returns 200, /health/ready degraded', false, `docker error: ${err.message}`);
    } finally {
      try {
        docker('start', 'redis');
        await waitFor(async () => (await request('GET', '/health/ready')).body?.checks?.redis?.status === 'up', 15_000, 500);
      } catch {
        /* ignore */
      }
    }
  }

  record(7, 'FAIL_NOTIFY -> event in ticket.events.dlq', null, 'run separately: restart consumer:notify with FAIL_NOTIFY=true, then "npm run test:acceptance -- --dlq"');

  for (const s of [custSock, agentSock, globexSock]) s.socket.close();
  await mongoose.disconnect();
  return finish();
}

function finish() {
  console.log('');
  console.table(results.map(({ no, check, result }) => ({ no, check, result })));
  const failed = results.filter((r) => r.result === 'FAIL').length;
  console.log(failed ? c.red(`${failed} check(s) failed`) : c.green('All executed checks passed'));
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(c.red(err.stack || err.message));
  process.exit(1);
});
