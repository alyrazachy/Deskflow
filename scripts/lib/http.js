// Tiny fetch wrapper for the scripts (Node 22 has fetch built in).
import { env } from '../../src/config/env.js';

export const BASE_URL = env.BASE_URL.replace(/\/$/, '');
export const API = `${BASE_URL}/api/v1`;

export async function request(method, path, { token, body, headers = {} } = {}) {
  const url = path.startsWith('http') ? path : `${path.startsWith('/health') ? BASE_URL : API}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

export async function login(email, password = env.SEED_PASSWORD) {
  const res = await request('POST', '/auth/login', { body: { email, password } });
  if (res.status !== 200) {
    throw new Error(`login ${email} failed: ${res.status} ${JSON.stringify(res.body)} (did you run "npm run seed"?)`);
  }
  return res.body; // { user, tenant, accessToken, refreshToken }
}

export const c = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};
