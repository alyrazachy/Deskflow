import type { NextConfig } from 'next';

/**
 * A4: security headers on every response.
 *
 * Content-Security-Policy notes
 *  - connect-src must allow the Socket.IO server (NEXT_PUBLIC_SOCKET_URL) over https and wss.
 *  - script-src keeps 'unsafe-inline' because Next.js hydration and next-themes use inline
 *    scripts and this config is static. A nonce-based policy (set per request in middleware)
 *    would remove it; that trade-off is discussed in the report.
 *  - 'unsafe-eval' is added in development only (React Refresh needs it).
 */
const isDev = process.env.NODE_ENV !== 'production';

function socketOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:3000';
  try {
    const u = new URL(raw);
    const ws = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return [u.origin, `${ws}//${u.host}`];
  } catch {
    return [];
  }
}

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${socketOrigins().join(' ')}${isDev ? ' ws://localhost:*' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // browsers ignore HSTS on plain-http responses, so this is harmless for `next start` on localhost
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
