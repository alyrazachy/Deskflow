# DeskFlow Web (Assignment 4)

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · TanStack Query 5 · zod · Socket.IO client.
It talks to the DeskFlow API in the repository root (Assignment 3 backend).

## Run locally (with the API already running on :3000 — see the root README)

```bash
cd web
cp .env.example .env.local
npm install
npm run dev            # http://localhost:3001
```

## Scripts

| Command | |
|---|---|
| `npm run dev` / `npm run build` / `npm start` | develop / production build / serve the build on :3001 |
| `npm run lint` · `npm run typecheck` | ESLint (next/core-web-vitals + TS) · `tsc --noEmit` |
| `npm test` | Jest + React Testing Library (unit/component tests) |
| `npm run test:e2e:install` then `npm run test:e2e` | Playwright (starts `npm run dev` itself; API must run with seed data) |

## Rendering strategy per page

Compare with the symbols printed by `npm run build` (○ Static, ƒ Dynamic; ISR pages are static with a *Revalidate* value of 2m).

| Route | Strategy | Build symbol | Why |
|---|---|---|---|
| `/` | SSG | ○ | Marketing content without per-user data - built once and served from the CDN. |
| `/pricing` | ISR (`revalidate = 120`) | ○ + Revalidate 2m | Plans come from `GET /api/v1/plans`, change rarely, so a cached page refreshed every 2 minutes is fast and fresh enough. |
| `/login`, `/register` | SSG shell + client form | ○ | Nothing to fetch; only the form (validation, submit) needs JavaScript. |
| `/forbidden` | SSG | ○ | Static 403 page that middleware rewrites to. |
| `/dashboard` | SSR | ƒ | Per-user, per-tenant numbers that must be current on every request; fetched on the server with the user's token. |
| `/tickets` | SSR shell + CSR (TanStack Query) | ƒ | The session is checked on the server; the list is highly interactive (filters, search, pagination, live updates), so it is fetched in the browser. |
| `/tickets/[id]` | SSR + client island | ƒ | Ticket fetched on the server (real 404 via `notFound()`), then hydrated into TanStack Query for optimistic updates and live changes. |
| `/admin/users` | SSR | ƒ | Role check on the server on every request (403 for non-admins). |
| `/api/*` | Route handlers | ƒ | Auth cookies + BFF proxy to the API. |

## Client boundaries (`"use client"`)

Pages and layouts are Server Components. Client components exist only where browser APIs, state or event handlers are needed:

| Component | Why it is a client component |
|---|---|
| `Providers` | React context for the TanStack Query cache, next-themes and the toast container. |
| `RealtimeProvider` | Owns the Socket.IO connection and updates the query cache on events. |
| `LoginForm`, `RegisterForm`, `NewTicketForm` | Controlled inputs, instant zod validation, submit handlers. |
| `TicketsClient` | Filter/search/pagination state and `useQuery`. |
| `TicketDetail` | Optimistic status mutation with rollback, comment form, joins the ticket room. |
| `UsersTable` | Role `<select>` with a mutation. |
| `NavLinks`, `MobileMenu`, `ThemeToggle`, `LogoutButton` | `usePathname`, open/close state, theme toggle, logout click. |
| `error.tsx` | Error boundaries must be client components (`reset()`). |

## How tokens are stored and protected

* Login/register go through **our own route handlers** (`/api/auth/*`). They call the API and put the access token (15 min) and the rotating refresh token (7 days) into **httpOnly, SameSite=Lax, Secure (prod)** cookies. Tokens are never returned to the browser and never stored in localStorage.
* Server Components and the **Server Action** read the cookie on the server and call the API with `Authorization: Bearer`.
* Client components call `/api/bff/*`, a backend-for-frontend proxy that attaches the token server-side.
* **Refresh**: middleware refreshes an expired access token before rendering protected pages (and passes the new cookie to the same request); the BFF refreshes once on a 401 and retries. Logout revokes the refresh token at the API and deletes both cookies.
* **Sockets**: the browser gets a separate **2-minute, socket-only token** from `/api/auth/socket-token`; the API rejects it on REST endpoints.
* **Authorization**: middleware (redirect / 403 rewrite) + a server-side session check in every protected layout/page + the API's own RBAC. Hiding buttons is only UX.
