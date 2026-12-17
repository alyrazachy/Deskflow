/**
 * Seed: resets the database and creates two tenants - Acme and Globex - each with
 * 1 admin, 2 agents, 2 customers and 5 tickets (+ a few comments).
 * All users share the password SEED_PASSWORD (default: Password123!).
 *
 *   npm run seed
 */
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createClient } from 'redis';
import { env } from '../src/config/env.js';
import { connectMongo } from '../src/db/mongo.js';
import { runWithTenant } from '../src/context/tenantContext.js';
import { Tenant, User, Ticket, Comment, Counter, RefreshToken, AuditLog, ProcessedNotification } from '../src/models/index.js';
import { withTimeout } from '../src/utils/timeout.js';

const TENANTS = [
  { name: 'Acme Corporation', slug: 'acme', domain: 'acme.test', plan: 'pro' },
  { name: 'Globex Inc.', slug: 'globex', domain: 'globex.test', plan: 'free' },
];

const TICKET_TEMPLATES = [
  { title: 'Cannot log in to the customer portal', description: 'I get "invalid session" right after entering my password.', priority: 'high', status: 'open' },
  { title: 'Invoice shows the wrong billing address', description: 'The March invoice still uses our old office address.', priority: 'medium', status: 'open' },
  { title: 'Export to CSV times out', description: 'Exporting more than 5,000 rows never finishes.', priority: 'high', status: 'in_progress' },
  { title: 'Add dark mode to the dashboard', description: 'Our support team works night shifts, a dark theme would help.', priority: 'low', status: 'resolved' },
  { title: 'Password reset email not received', description: 'The reset email never arrives, spam folder checked.', priority: 'medium', status: 'closed' },
];

const PATH = { open: ['open'], in_progress: ['open', 'in_progress'], resolved: ['open', 'in_progress', 'resolved'], closed: ['open', 'in_progress', 'resolved', 'closed'] };

async function clearRedis() {
  const client = createClient({ url: env.REDIS_URL, socket: { connectTimeout: 1500, reconnectStrategy: false } });
  client.on('error', () => {});
  try {
    await withTimeout(client.connect(), 2000, 'redis connect');
    let n = 0;
    for await (const key of client.scanIterator({ MATCH: 'cache:*', COUNT: 200 })) { await client.del(key); n++; }
    for await (const key of client.scanIterator({ MATCH: 'rl:*', COUNT: 200 })) { await client.del(key); n++; }
    console.log(`  redis: cleared ${n} cache / rate-limit keys`);
  } catch (err) {
    console.log(`  redis: skipped (${err.message})`);
  } finally {
    await client.disconnect().catch(() => {});
  }
}

async function seedTenant(def, passwordHash) {
  const tenant = await Tenant.create({ name: def.name, slug: def.slug, plan: def.plan });
  return runWithTenant({ tenantId: tenant._id }, async () => {
    const short = def.slug === 'acme' ? 'Acme' : 'Globex';
    const users = await User.insertMany([
      { name: `${short} Admin`, email: `admin@${def.domain}`, role: 'admin', passwordHash },
      { name: `${short} Agent One`, email: `agent1@${def.domain}`, role: 'agent', passwordHash },
      { name: `${short} Agent Two`, email: `agent2@${def.domain}`, role: 'agent', passwordHash },
      { name: `${short} Customer One`, email: `customer1@${def.domain}`, role: 'customer', passwordHash },
      { name: `${short} Customer Two`, email: `customer2@${def.domain}`, role: 'customer', passwordHash },
    ]);
    const [admin, agent1, agent2, customer1, customer2] = users;
    const agents = [agent1, agent2];
    const customers = [customer1, customer2];

    const tickets = [];
    for (const [i, t] of TICKET_TEMPLATES.entries()) {
      const customer = customers[i % 2];
      const assignee = t.status === 'open' && i === 0 ? null : agents[i % 2];
      const steps = PATH[t.status];
      const created = new Date(Date.now() - (5 - i) * 86_400_000);
      const history = steps.map((to, k) => ({ from: k === 0 ? null : steps[k - 1], to, by: k === 0 ? customer._id : assignee?._id ?? admin._id, at: new Date(created.getTime() + k * 3_600_000) }));
      tickets.push({
        ticketNumber: i + 1,
        title: `${t.title}`,
        description: t.description,
        priority: t.priority,
        status: t.status,
        customerId: customer._id,
        assigneeId: assignee?._id ?? null,
        createdBy: customer._id,
        statusHistory: history,
        resolvedAt: ['resolved', 'closed'].includes(t.status) ? new Date(created.getTime() + 2 * 3_600_000) : undefined,
        closedAt: t.status === 'closed' ? new Date(created.getTime() + 3 * 3_600_000) : undefined,
        createdAt: created,
        updatedAt: created,
      });
    }
    const createdTickets = await Ticket.insertMany(tickets);
    await Counter.create({ name: 'ticket', seq: createdTickets.length });

    const comments = [];
    for (const t of createdTickets.slice(1, 4)) {
      comments.push({ ticketId: t._id, authorId: t.customerId, authorRole: 'customer', body: 'Any update on this, please?' });
      comments.push({ ticketId: t._id, authorId: t.assigneeId ?? admin._id, authorRole: 'agent', body: 'We are looking into it and will update you shortly.' });
    }
    await Comment.insertMany(comments);
    for (const t of createdTickets) {
      const count = comments.filter((c) => String(c.ticketId) === String(t._id)).length;
      if (count) await Ticket.updateOne({ _id: t._id }, { $set: { commentCount: count } });
    }

    return { tenant, users, tickets: createdTickets };
  });
}

async function main() {
  console.log('Seeding DeskFlow...');
  await connectMongo();
  await mongoose.connection.dropDatabase();
  console.log(`  mongo: dropped database "${mongoose.connection.name}"`);
  for (const m of [Tenant, User, Ticket, Comment, Counter, RefreshToken, AuditLog, ProcessedNotification]) await m.createIndexes();
  console.log('  mongo: indexes created');
  await clearRedis();

  const passwordHash = await bcrypt.hash(env.SEED_PASSWORD, env.BCRYPT_ROUNDS);
  const rows = [];
  for (const def of TENANTS) {
    const { tenant, users, tickets } = await seedTenant(def, passwordHash);
    console.log(`  ${tenant.name} (${tenant.slug}) id=${tenant._id}: ${users.length} users, ${tickets.length} tickets`);
    for (const u of users) rows.push({ tenant: def.slug, role: u.role, email: u.email, id: String(u._id) });
  }

  console.log(`\nAll users have the password: ${env.SEED_PASSWORD}`);
  console.table(rows);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
