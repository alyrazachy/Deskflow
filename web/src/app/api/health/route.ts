import { NextResponse } from 'next/server';
import { API_URL } from '@/lib/config';

/**
 * GET /api/health - JSON status of the frontend and of the DeskFlow API it talks to.
 * Reads the server-only environment variable API_URL (set in Vercel, never committed).
 * Open it in the browser: https://<your-app>.vercel.app/api/health
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  let api: 'up' | 'down' = 'down';
  let latencyMs: number | null = null;
  const started = Date.now();
  try {
    const res = await fetch(`${API_URL}/health/live`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    api = res.ok ? 'up' : 'down';
    latencyMs = Date.now() - started;
  } catch {
    api = 'down';
  }
  return NextResponse.json({
    service: 'deskflow-web',
    status: 'ok',
    apiConfigured: Boolean(process.env.API_URL), // true only when the env var is set on the server
    api,
    latencyMs,
    time: new Date().toISOString(),
  });
}
