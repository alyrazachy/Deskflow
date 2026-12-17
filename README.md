# DeskFlow – Multi-Tenant Support-Ticket SaaS

DeskFlow lets many companies (**tenants**) manage customer-support tickets on **one shared deployment** while each tenant's data stays completely separated.

| Concern | Technology |
|---|---|
| API | Node.js 22, Express 5 (routes → controllers → services → models), zod |
| Data | MongoDB 7 + Mongoose 8 (central tenant plugin) |
| Real-time | Socket.IO 4.8 (JWT handshake, rooms, presence, typing, re-sync) |
| Cache / rate limit | Redis 7 + node-redis 4 |
| Events | Apache Kafka 3.9 (KRaft, `apache/kafka` image) + kafkajs |
| Ops | Docker Compose, structured JSON logs (pino) with correlation ids |

![Architecture](docs/architecture.png)

Draw.io source: [`docs/architecture.drawio`](docs/architecture.drawio) (exports: `docs/architecture.png`, `docs/architecture.svg`).

> **Monorepo:** the backend (Assignment 3) lives in the repository root, the Next.js web app (Assignment 4) in [`web/`](web/README.md).
> Deployment guide (Vercel + Render + Atlas + Upstash): [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

| | URL |
|---|---|
| Web (Vercel) | `https://<your-app>.vercel.app` ← fill in after deploying |
| API (Render) | `https://<your-api>.onrender.com` ← fill in after deploying |

## Full stack in five commands (Assignment 4)

```bash
cp .env.example .env && cp web/.env.example web/.env.local
docker compose up -d          # MongoDB, Redis, Kafka
npm run setup                 # installs the API and the web app
npm run seed                  # Acme + Globex demo data
npm run start:all             # API :3000 + web :3001  ->  open http://localhost:3001
```

Tests: `npm --prefix web test` (Jest) · `npm --prefix web run test:e2e` (Playwright, after `npm --prefix web run test:e2e:install`) · `npm run test:api` (Postman/Newman against the running API, freshly seeded).
CI (`.github/workflows/ci.yml`) runs lint, type-check, unit tests and the build of the web app, plus the Newman contract tests against a real MongoDB + Redis, on every push.

### Report paragraphs (Assignment 4)

**Backend choice.** The web app reuses the Assignment 3 Express 5 + MongoDB backend, extended with the missing contract endpoints: public `GET /api/v1/plans`, free-text `q` search on `GET /tickets`, `PATCH /users/:id/role` (admin only) and `POST /auth/socket-token`. It already had multi-tenancy, RBAC, the status workflow with 409, one JSON error format, Redis caching and Socket.IO, so the frontend could focus on rendering, UX and tests. For free cloud hosting it runs on Render with MongoDB Atlas and Upstash Redis and `KAFKA_ENABLED=false`; the full stack (with Kafka) runs locally with Docker Compose.

**Tokens.** Access (15 min) and rotating refresh (7 days) tokens are stored only in **httpOnly, SameSite=Lax, Secure** cookies set by Next.js route handlers - never in localStorage and never visible to JavaScript, so XSS cannot steal them and cross-site requests do not carry them. Server Components, the Server Action and a backend-for-frontend proxy (`/api/bff/*`) attach the token on the server. Middleware refreshes expired access tokens; logout revokes the refresh token at the API. The socket connection uses a separate 2-minute token that the API refuses on REST.

**Tenant separation.** The tenant id is never sent by the browser. The API takes it from the verified JWT and a single Mongoose plugin adds it to every query, so another tenant's ticket simply returns 404. Socket events are emitted only to the tenant's staff room, the owning customer and the ticket room; the Redis cache key contains the tenant and the visibility scope; the web app just forwards the user's own token.

---

---

## Backend only - quick start (5 commands)

Requires **Node.js 22+** and **Docker Desktop**.

```bash
cp .env.example .env          # Windows PowerShell: copy .env.example .env
docker compose up -d          # MongoDB, Redis, Kafka (+ topic creation)
npm install
npm run seed                  # Acme + Globex demo data
npm start                     # API + Socket.IO on http://localhost:3000
```

Start the two Kafka consumers, each in its own terminal:

```bash
npm run consumer:notify       # consumer group: notification-service
npm run consumer:audit        # consumer group: audit-service
```

Check everything: `docker compose ps` (mongo, redis, kafka **healthy**; `kafka-init` exited 0 after creating `ticket.events` with 3 partitions) and `curl http://localhost:3000/health/ready`.

### Seeded accounts (password `Password123!`)

| Tenant | admin | agents | customers |
|---|---|---|---|
| Acme (`acme`) | `admin@acme.test` | `agent1@acme.test`, `agent2@acme.test` | `customer1@acme.test`, `customer2@acme.test` |
| Globex (`globex`) | `admin@globex.test` | `agent1@globex.test`, `agent2@globex.test` | `customer1@globex.test`, `customer2@globex.test` |

Each tenant also gets 5 tickets (all statuses and priorities) and a few comments.

---

## Useful scripts

| Command | What it does |
|---|---|
| `npm run dev` | API with auto-restart (`node --watch`) |
| `npm run seed` | Reset DB, create Acme + Globex |
| `npm run test:tenant` | `scripts/tenantTest.js` – Globex admin tries to read/update/delete Acme data → every call must be **404** |
| `npm run test:acceptance` | Automated acceptance checks 1–6 (needs API + both consumers running) |
| `npm run test:acceptance -- --dlq` | Acceptance check 7 (start `consumer:notify` with `FAIL_NOTIFY=true` first) |
| `npm run replay [-- <eventId>]` | Re-sends an already delivered event (same eventId) → consumer logs *DUPLICATE event ignored* |
| `npm run dlq:read` | Prints the messages in `ticket.events.dlq` |

Pretty logs during development: `npm start | npx pino-pretty`.

Postman: import [`postman/DeskFlow.postman_collection.json`](postman/DeskFlow.postman_collection.json). Folders run top-to-bottom; tokens and ids are saved into collection variables automatically.

Socket test page: open **http://localhost:3000/socket-test.html** in two or three browser windows (e.g. Acme customer, Acme agent, Globex agent).

---

## Acceptance demonstration – how to reproduce

| # | Check | How |
|---|---|---|
| 1 | Customer creates a ticket → Acme agent gets `ticket:created` < 1 s, Globex agent gets nothing | socket test page (3 windows) or `npm run test:acceptance` |
| 2 | Agent changes status → customer gets `ticket:updated`; notification consumer logs **one** email; replaying the event logs no second one | PATCH status, watch the `consumer:notify` terminal, then `npm run replay` |
| 3 | `GET /tickets` → `X-Cache: MISS`, then `HIT`, then `MISS` after an update | Postman folder 4 / acceptance test |
| 4 | Globex admin requesting an Acme ticket id → 404 | `npm run test:tenant` |
| 5 | 6th login attempt within a minute → 429 + `Retry-After` | Postman folder 7 / acceptance test |
| 6 | Redis stopped → API still 200, `/health/ready` = `degraded` | `docker compose stop redis`, call the API, `docker compose start redis` |
| 7 | `FAIL_NOTIFY=true` → event ends in `ticket.events.dlq` | see below |

**DLQ demo (check 7):**

```bash
# stop the normal notification consumer (Ctrl+C), then:
FAIL_NOTIFY=true npm run consumer:notify                       # macOS / Linux / Git Bash
$env:FAIL_NOTIFY="true"; npm run consumer:notify               # Windows PowerShell
# create or update any ticket -> 3 retries with back-off -> "event moved to DLQ"
npm run dlq:read
```

---

## API (all under `/api/v1`)

| Method | Path | Roles | Notes |
|---|---|---|---|
| POST | `/auth/register` | public | creates tenant + first admin → **201** |
| POST | `/auth/login` | public | rate-limited 5/min per IP+email; `tenantSlug` optional |
| POST | `/auth/refresh` | public | rotates the refresh token |
| POST | `/auth/logout` | any | revokes the refresh token (`?all=true` = all devices) → 204 |
| GET | `/auth/me` | any | |
| GET / PATCH | `/tenants/me` | any / admin | |
| GET | `/users` | admin, agent | `?role=&page=&limit=` |
| POST / PATCH / DELETE | `/users[/:id]` | admin | |
| GET | `/plans` | public | Free, Pro, Enterprise pricing plans |
| POST | `/auth/socket-token` | any | 2-minute token for the Socket.IO handshake only |
| PATCH | `/users/:id/role` | admin | `{ "role": "agent" }` - revokes the user's sessions |
| GET | `/tickets` | any (customer: own only) | `?q=&status=&priority=&assignee=<id>|me|unassigned&page=&limit=&sort=` · **cached**, `X-Cache` |
| POST | `/tickets` | any | customer: for self; staff: `customerId` required |
| GET | `/tickets/:id` | any (ownership) | |
| PATCH | `/tickets/:id` | admin, agent | title, description, priority, assigneeId, status |
| PATCH | `/tickets/:id/status` | admin, agent | invalid transition → **409** |
| DELETE | `/tickets/:id` | admin | |
| GET / POST | `/tickets/:id/comments` | any (ownership) | paginated |
| GET | `/stats` | any | counts per status/priority · **cached**, `X-Cache` |
| GET | `/audit` | admin | `?type=&ticketId=&page=&limit=` (tenant-scoped) |
| GET | `/health/live`, `/health/ready` | public | outside `/api/v1` |

**Error format** (every error, everywhere):

```json
{
  "error": {
    "status": 400,
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "email", "message": "Invalid email address", "code": "invalid_string" }],
    "correlationId": "8f0a6b9e-...",
    "timestamp": "2026-12-17T10:00:00.000Z"
  }
}
```

## Socket.IO events

| Direction | Event | Payload / ack |
|---|---|---|
| client → server | handshake `auth: { token }` | invalid/expired token → `connect_error` (`unauthorized`) |
| client → server | `sync:state` `{ ticketIds }` | ack `{ ok, snapshot: { rooms, joinedTickets, tickets, stats, onlineAgents } }` — sent on **every** connect |
| client → server | `ticket:join` / `ticket:leave` `{ ticketId }` | ack `{ ok, ticket, comments }` (ownership-checked) |
| client → server | `ticket:typing` `{ ticketId, isTyping }` | refused unless the socket joined that ticket |
| client → server | `presence:list` | ack `{ ok, agents }` |
| server → client | `ticket:created`, `ticket:updated`, `ticket:deleted`, `comment:added` | staff room + owning customer + ticket room |
| server → client | `ticket:typing`, `presence:agents` | ticket room / tenant room |

---

## Design decisions

### 1. REST API & authentication
Layered **routes → controllers → services → models**: routes declare validation and RBAC, controllers only translate HTTP, and every business rule (workflow, ownership, cache invalidation, socket emits, Kafka events) lives in the service layer. zod validates params/query/body; one error handler produces the single JSON error shape with the request's correlation id. Passwords are hashed with bcrypt. Login returns a **15-minute JWT** access token and an **opaque random refresh token**; only its SHA-256 hash is stored, it is **rotated** on every refresh (old one revoked), reuse of a revoked token revokes the whole token family, and **logout** revokes it. RBAC: `admin` manages users and sees everything, `agent` works on all tenant tickets, `customer` only on their own (ownership filter in the service → 404). An invalid status transition (`open → in_progress → resolved → closed` only) returns **409** with the allowed next states; the update is atomic (`findOneAndUpdate` on the expected current status) so two agents cannot race.

### 2. Multi-tenancy
Isolation is enforced in **one place**: the Mongoose plugin `src/models/plugins/tenantScope.js`, applied to every tenant-owned model. It adds `tenantId` (required, indexed, immutable), injects `{ tenantId }` into every query and `$match` into every aggregation, stamps it on new documents, and **throws** if no tenant is known instead of running an unscoped query. The tenantId comes from the **verified JWT**, kept in AsyncLocalStorage by the auth middleware — never from the request body (unknown body keys are stripped by zod). Bypasses are explicit (`runUnscoped`) and limited to: login lookup by email, refresh-token lookup by hash, and the consumers' duplicate check by eventId. Because another tenant's document is simply invisible, the API answers **404** (not 403) and does not even reveal that the id exists. Compound indexes such as `{ tenantId, ticketNumber }` and `{ tenantId, email }` keep values unique **per tenant**.

### 3. Real-time (Socket.IO)
The JWT is verified in the **handshake middleware**; invalid tokens never get a connection. Each socket joins `tenant:<id>`, `user:<id>` and — for staff — `tenant:<id>:staff`; `ticket:<id>` is joined only after the same ownership check as REST. Ticket events go to the staff room + the owning customer's user room + the ticket room, so other tenants receive nothing and customers only see their own tickets. Typing is only relayed inside a joined ticket room. Presence keeps a per-tenant list of online agents/admins (counting multiple tabs). Room membership lives in server memory and is lost on restart, so the client sends **`sync:state` on every connect**; the server re-joins the rooms (re-checking ownership) and returns a fresh snapshot in the **acknowledgement** — no page refresh needed. (With several API instances, presence would move to Redis and Socket.IO would use the Redis adapter.)

### 4. Redis
`GET /tickets` and `GET /stats` are cached for **60 s**. The key contains the **tenant**, the **visibility scope** (`staff` or `customer:<id>`) and, for tickets, the **sorted query string** (with `assignee=me` resolved to the user id), so nobody ever receives someone else's cached view. Every key is recorded in a per-tenant set and **every ticket/comment write deletes exactly that tenant's keys**. The login limiter uses `INCR` + `EXPIRE NX` per **IP + email**; the 6th attempt in the window returns **429** with `Retry-After`. Resilience: `disableOfflineQueue` + a 500 ms timeout on every call; if Redis is down the cache is bypassed, the limiter **fails open**, the API keeps answering 200 and `/health/ready` reports **degraded**.

### 5. Kafka
After each successful write the service publishes `ticket.created`, `ticket.status_changed` or `comment.added` (`eventId`, `type`, `tenantId`, `ticketId`, `occurredAt`, `payload`) to **`ticket.events` (3 partitions)**. The **message key is the ticketId**: Kafka only guarantees order inside a partition, and the same key always maps to the same partition, so all events of one ticket stay in order while different tickets are processed in parallel. Publishing is fire-and-forget with a timeout — if Kafka is down the HTTP request still succeeds (the event is lost and logged; a **transactional outbox** would be the production fix).
The **notification-service** is **idempotent** because Kafka delivers *at least once*: it skips an eventId already present in `processedNotifications` and records it under a **unique index** after sending (a crash between sending and recording could still repeat one email — the classic at-least-once window). A failed send is retried **3 times with exponential back-off** (0.5 s, 1 s, 2 s), then the event is published to **`ticket.events.dlq`** with the error and its source offset and the offset is committed, so one poison message never blocks its partition. The **audit-service** has its **own consumer group**, so it receives every event independently and stores it in `auditLogs` (unique eventId → idempotent too), exposed by the admin-only, tenant-scoped, paginated `GET /api/v1/audit`.

### 6. Health, logging & setup
`/health/live` only says the process runs. `/health/ready` pings MongoDB, Redis and Kafka with short timeouts: MongoDB down ⇒ **down (503)** because no request can be served; Redis or Kafka down ⇒ **degraded (200)** because requests still work. Every request is logged as one JSON line (pino) with a **correlation id** (taken from `X-Correlation-Id` or generated, returned in the response header and in error bodies), plus tenant and user ids — one request can be traced across log lines.

---

## Project structure

```
src/
  app.js, server.js          Express app, HTTP + Socket.IO bootstrap, graceful shutdown
  config/                    env (zod-validated), logger (pino)
  context/tenantContext.js   AsyncLocalStorage: runWithTenant / runUnscoped
  models/                    Mongoose models + plugins/tenantScope.js
  middleware/                auth + RBAC, validate (zod), request logger, error handler
  validators/                zod schemas
  services/                  business logic: auth, users, tickets/comments/stats, cache, rate limit, audit, health
  controllers/, routes/      HTTP layer (/api/v1, /health)
  sockets/                   Socket.IO server + emitter (room naming)
  kafka/                     client, topic creation, producer (publishEvent)
consumers/                   notification.consumer.js, audit.consumer.js
scripts/                     seed, tenantTest, acceptanceTest, replayEvent, readDlq
public/                      socket-test.html (+ .js)
postman/                     exported Postman collection
docs/                        architecture.drawio + PNG/SVG exports
```

## Troubleshooting

* **`npm start` exits with "failed to start"** – MongoDB is not reachable; run `docker compose up -d` and wait until `docker compose ps` shows it healthy.
* **Consumers print "waiting for Kafka..."** – Kafka needs ~15 s on first start; they connect automatically.
* **Ports in use** – change the left side of the `ports:` mappings in `docker-compose.yml` and the URLs in `.env`.
* **Reset everything** – `docker compose down -v && docker compose up -d && npm run seed`.
