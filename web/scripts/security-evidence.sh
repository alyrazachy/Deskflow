#!/usr/bin/env bash
# A4 security evidence - run once on `main` (BEFORE) and once on `a4-security` (AFTER),
# against local `npm run build && npm start` or the live Vercel URL, and screenshot the output.
#
#   BASE=http://localhost:3001 bash scripts/security-evidence.sh
#   BASE=https://<your-app>.vercel.app bash scripts/security-evidence.sh
set -u
BASE="${BASE:-http://localhost:3001}"
ORIGIN="$BASE"   # a browser on our own site sends this Origin; curl does not unless told to

line() { printf '\n==================== %s ====================\n' "$1"; }

line "1. Security headers on GET /login"
curl -s -o /dev/null -D - "$BASE/login" | grep -iE '^(HTTP|content-security-policy|x-frame-options|x-content-type-options|referrer-policy|strict-transport-security|permissions-policy|x-powered-by)'

line "2a. Input validation: mass assignment + NoSQL operator in /api/auth/login"
curl -s -i -X POST "$BASE/api/auth/login" \
  -H "Origin: $ORIGIN" -H 'Content-Type: application/json' \
  -d '{"email":{"$ne":null},"password":"x","role":"admin"}' | sed -n '1p;/^{/p'

line "2b. Input validation: missing fields in /api/auth/register"
curl -s -i -X POST "$BASE/api/auth/register" \
  -H "Origin: $ORIGIN" -H 'Content-Type: application/json' \
  -d '{"companyName":"A","slug":"Bad Slug!","email":"not-an-email","password":"short"}' | sed -n '1p;/^{/p'

line "3. Authorization in the Route Handler: /api/bff/tickets with NO cookies"
curl -s -i "$BASE/api/bff/tickets" | sed -n '1p;/^{/p'

line "3b. CSRF: state-changing call from a foreign Origin"
curl -s -i -X POST "$BASE/api/bff/tickets" \
  -H 'Origin: https://evil.example' -H 'Content-Type: application/json' \
  -d '{"title":"csrf","description":"forged","priority":"low"}' | sed -n '1p;/^{/p'

line "4. Rate limiting: 12 login attempts from one client (limit 10/min)"
for i in $(seq 1 12); do
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$BASE/api/auth/login" \
    -H "Origin: $ORIGIN" -H 'Content-Type: application/json' \
    -d "{\"email\":\"user$i@example.com\",\"password\":\"wrong-password\"}")
  echo "attempt $i -> HTTP $code"
done
