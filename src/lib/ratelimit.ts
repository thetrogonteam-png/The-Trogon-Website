import 'server-only';
import { headers } from 'next/headers';
const buckets = new Map<string, { n: number; reset: number }>();
export async function clientIp() {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'local').trim();
}
/** Returns true if allowed. */
export function allow(key: string, limit: number, windowMs: number) {
  const now = Date.now(); const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return true; }
  b.n++; if (buckets.size > 50000) buckets.clear();
  return b.n <= limit;
}
