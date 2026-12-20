import 'server-only';
import { NextResponse } from 'next/server';
import type { z } from 'zod';

/**
 * Small helpers shared by the Route Handlers (A4 security hardening).
 * Every error leaves in the same shape as the API's errors:
 *   { error: { status, code, message, details? } }
 * and never contains a stack trace or an upstream error text.
 */
export function jsonError(status: number, code: string, message: string, details?: unknown, headers?: HeadersInit) {
  return NextResponse.json({ error: { status, code, message, ...(details !== undefined && { details }) } }, { status, headers });
}

const MAX_BODY_BYTES = 10_000; // login/register bodies are tiny; anything bigger is abuse

/**
 * Reads and validates a JSON body against a zod schema.
 * Returns { data } on success or { response } with a 400 / 413 / 415 to send back as-is.
 * Only `data` (the parsed, stripped object) may be forwarded - never the raw body.
 */
export async function parseJsonBody<S extends z.ZodTypeAny>(
  req: Request,
  schema: S
): Promise<{ data: z.infer<S>; response?: never } | { data?: never; response: NextResponse }> {
  if (!req.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return { response: jsonError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json') };
  }
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) {
    return { response: jsonError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large') };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { response: jsonError(400, 'INVALID_JSON', 'Request body is not valid JSON') };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    // fieldErrors: per-field problems; formErrors: object-level ones such as unrecognised keys (.strict())
    const { fieldErrors, formErrors } = parsed.error.flatten();
    return {
      response: jsonError(400, 'VALIDATION_ERROR', 'Request validation failed', {
        ...fieldErrors,
        ...(formErrors.length > 0 && { _request: formErrors }),
      }),
    };
  }
  return { data: parsed.data };
}

/**
 * CSRF defence for cookie-authenticated, state-changing requests:
 * the Origin header must match the host this app is served from.
 * (Server Actions get this check from Next.js; custom Route Handlers do not.)
 */
export function checkSameOrigin(req: Request): NextResponse | null {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return null;
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {
    originHost = null;
  }
  if (!originHost || originHost !== host) {
    return jsonError(403, 'CROSS_SITE_REQUEST', 'Cross-site request blocked');
  }
  return null;
}
