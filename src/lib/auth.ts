import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import bcrypt from 'bcryptjs';
import { q, one } from './db';

export type User = {
  id: number; email: string; name: string | null; role: 'admin' | 'reader'; plan: 'free' | 'paid' | 'comp';
  email_pref: 'all' | 'following' | 'none'; push_pref: boolean; banned: boolean; unsubscribe_token: string; created_at: string;
  password_hash?: string | null;
};
const COOKIE = 'trogon_session';
const DAYS = 90;
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (n = 32) => crypto.randomBytes(n).toString('base64url');

export async function createSession(userId: number, opts: { verified?: boolean } = {}) {
  const token = randomToken();
  await q(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2, now() + interval '${DAYS} days')`, [sha(token), userId]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: DAYS * 86400,
  });
  // Only an emailed link (or password reset) proves the reader owns the address.
  await q(`UPDATE users SET last_seen_at = now()${opts.verified ? ', email_verified_at = COALESCE(email_verified_at, now())' : ''} WHERE id=$1`, [userId]);
}

export async function destroySession() {
  const c = await cookies(); const t = c.get(COOKIE)?.value;
  if (t) await q(`DELETE FROM sessions WHERE token_hash=$1`, [sha(t)]);
  c.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const u = await one<User>(
    `SELECT u.id,u.email,u.name,u.role,u.plan,u.email_pref,u.push_pref,u.banned,u.unsubscribe_token,u.created_at
       FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at > now()`, [sha(t)]);
  if (u?.banned && u.role !== 'admin') return null;
  return u;
}

export async function requireUser(next = '/') {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}
export async function requireAdmin() {
  const u = await currentUser();
  if (!u || u.role !== 'admin') redirect('/login?next=/admin');
  return u;
}
/** For route handlers: returns admin or null (caller responds 401). */
export async function adminOrNull() {
  const u = await currentUser();
  return u?.role === 'admin' ? u : null;
}

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const checkPassword = (p: string, h: string | null | undefined) => (h ? bcrypt.compare(p, h) : Promise.resolve(false));

/** Find or create a reader by email. */
export async function upsertReader(email: string, name?: string | null, source = 'signup') {
  const e = email.trim().toLowerCase();
  const existing = await one<User>(`SELECT * FROM users WHERE email=$1`, [e]);
  if (existing) return { user: existing, created: false };
  const user = await one<User>(
    `INSERT INTO users (email, name, unsubscribe_token, source) VALUES ($1,$2,$3,$4) RETURNING *`,
    [e, name?.trim() || null, randomToken(18), source]);
  return { user: user!, created: true };
}

export async function createLoginToken(email: string, purpose: 'login' | 'reset', nextPath?: string) {
  const token = randomToken();
  const mins = purpose === 'login' ? 30 : 60;
  await q(`INSERT INTO login_tokens (token_hash, email, purpose, next_path, expires_at) VALUES ($1,$2,$3,$4, now() + interval '${mins} minutes')`,
    [sha(token), email.toLowerCase(), purpose, nextPath || null]);
  return token;
}
export async function consumeLoginToken(token: string, purpose: 'login' | 'reset') {
  return one<{ email: string; next_path: string | null }>(
    `UPDATE login_tokens SET used_at = now() WHERE token_hash=$1 AND purpose=$2 AND used_at IS NULL AND expires_at > now() RETURNING email, next_path`,
    [sha(token), purpose]);
}
export function safeNext(n: unknown, fallback = '/') {
  const s = typeof n === 'string' ? n : '';
  return s.startsWith('/') && !s.startsWith('//') ? s : fallback;
}
