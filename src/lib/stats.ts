import 'server-only';
import crypto from 'node:crypto';
import { q } from './db';

const SALT = process.env.SESSION_SECRET || 'trogon';
export function visitorHash(ip: string, ua: string) {
  const day = new Date().toISOString().slice(0, 10);
  return crypto.createHash('sha256').update(`${SALT}|${day}|${ip}|${ua}`).digest('base64url').slice(0, 22);
}
export async function record(kind: 'view' | 'read', path: string, postId: number | null, referrer: string | null, visitor: string) {
  await q(`INSERT INTO events (kind, post_id, path, referrer, visitor) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
    [kind, postId, path.slice(0, 300), referrer?.slice(0, 120) || null, visitor]);
}
