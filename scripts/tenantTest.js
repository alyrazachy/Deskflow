/**
 * tenantTest.js - proves tenant isolation through the public API.
 *
 * A user of tenant B (Globex admin - the most powerful role) tries to read, update
 * and delete data that belongs to tenant A (Acme). Every attempt must answer 404:
 * the other tenant's document simply does not exist for the caller (we do not even
 * reveal that the id exists, so 403 would be wrong).
 *
 * Also checks that a "tenantId" smuggled into a request body is ignored.
 *
 *   npm run seed && npm start      (in another terminal)
 *   npm run test:tenant
 */
import { request, login, c } from './lib/http.js';

const results = [];
function check(name, actual, expected) {
  const pass = actual === expected;
  results.push({ check: name, expected, actual, result: pass ? 'PASS' : 'FAIL' });
  console.log(`${pass ? c.green('PASS') : c.red('FAIL')}  ${name}  ${c.dim(`(expected ${expected}, got ${actual})`)}`);
  return pass;
}

async function main() {
  console.log(c.bold('\nDeskFlow - tenant isolation test\n'));

  const acme = await login('admin@acme.test');
  const globex = await login('admin@globex.test');
  console.log(`Tenant A: ${acme.tenant.name} (${acme.tenant.id})`);
  console.log(`Tenant B: ${globex.tenant.name} (${globex.tenant.id})\n`);

  // ---- data that belongs to Acme ----
  const acmeTickets = await request('GET', '/tickets?limit=5', { token: acme.accessToken });
  const acmeTicket = acmeTickets.body.data.find((t) => t.status !== 'closed') ?? acmeTickets.body.data[0];
  const acmeUsers = await request('GET', '/users?role=customer', { token: acme.accessToken });
  const acmeUser = acmeUsers.body.data[0];
  console.log(c.cyan(`Target Acme ticket: ${acmeTicket.id} ("${acmeTicket.title}", status ${acmeTicket.status})`));
  console.log(c.cyan(`Target Acme user:   ${acmeUser.id} (${acmeUser.email})\n`));

  const B = { token: globex.accessToken };
  console.log(c.bold('Globex admin -> Acme resources'));

  // READ
  check('GET    /tickets/:acmeTicketId', (await request('GET', `/tickets/${acmeTicket.id}`, B)).status, 404);
  check('GET    /tickets/:acmeTicketId/comments', (await request('GET', `/tickets/${acmeTicket.id}/comments`, B)).status, 404);
  check('GET    /users/:acmeUserId', (await request('GET', `/users/${acmeUser.id}`, B)).status, 404);

  // UPDATE
  check('PATCH  /tickets/:acmeTicketId', (await request('PATCH', `/tickets/${acmeTicket.id}`, { ...B, body: { title: 'hacked by globex' } })).status, 404);
  check('PATCH  /tickets/:acmeTicketId/status', (await request('PATCH', `/tickets/${acmeTicket.id}/status`, { ...B, body: { status: 'in_progress' } })).status, 404);
  check('POST   /tickets/:acmeTicketId/comments', (await request('POST', `/tickets/${acmeTicket.id}/comments`, { ...B, body: { body: 'cross-tenant comment' } })).status, 404);
  check('PATCH  /users/:acmeUserId', (await request('PATCH', `/users/${acmeUser.id}`, { ...B, body: { name: 'hacked' } })).status, 404);

  // DELETE
  check('DELETE /tickets/:acmeTicketId', (await request('DELETE', `/tickets/${acmeTicket.id}`, B)).status, 404);
  check('DELETE /users/:acmeUserId', (await request('DELETE', `/users/${acmeUser.id}`, B)).status, 404);

  // LIST never leaks
  const globexList = await request('GET', '/tickets?limit=100', B);
  const leaked = globexList.body.data.filter((t) => t.tenantId === acme.tenant.id).length;
  check('GET    /tickets (Globex list) contains Acme tickets', leaked, 0);

  // body tenantId is ignored: the ticket is created in the caller's tenant
  const globexCustomers = await request('GET', '/users?role=customer', B);
  const smuggled = await request('POST', '/tickets', {
    ...B,
    body: { title: 'tenantId injection attempt', description: 'body says Acme', priority: 'low', customerId: globexCustomers.body.data[0].id, tenantId: acme.tenant.id },
  });
  check('POST   /tickets with body.tenantId=Acme -> created in Globex', smuggled.body?.tenantId === globex.tenant.id ? 'globex' : 'acme', 'globex');
  if (smuggled.body?.id) await request('DELETE', `/tickets/${smuggled.body.id}`, B);

  // the Acme data is untouched
  const after = await request('GET', `/tickets/${acmeTicket.id}`, { token: acme.accessToken });
  check('Acme ticket still exists and is unchanged (as Acme admin)', after.status === 200 && after.body.title === acmeTicket.title ? 'unchanged' : 'changed', 'unchanged');

  const failed = results.filter((r) => r.result === 'FAIL').length;
  console.log('');
  console.table(results);
  console.log(failed ? c.red(`\n${failed} check(s) FAILED`) : c.green(`\nAll ${results.length} isolation checks passed - tenant B cannot read, update or delete tenant A data.`));
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(c.red(err.message));
  process.exit(1);
});
