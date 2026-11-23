import 'server-only';
import { headers } from 'next/headers';

/**
 * Small fixed-window rate limiter, kept in server memory. Good enough for one demo instance;
 * on several instances (Vercel), Supabase Auth's own per-IP limits still apply behind it.
 * Swap for a shared store (e.g. Upstash Redis) in production.
 */
const buckets = new Map<string, { n: number; reset: number }>();

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'unknown').trim();
}

/** Returns true when the call is allowed. `key` should combine the action and who is calling. */
export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    if (buckets.size > 10_000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    return true;
  }
  b.n += 1;
  return b.n <= limit;
}
