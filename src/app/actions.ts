'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import {
  currentUser, createSession, destroySession, createLoginToken, consumeLoginToken,
  checkPassword, hashPassword, safeNext, randomToken, type User,
} from '@/lib/auth';
import { sendOne, loginEmail } from '@/lib/email';
import { SITE, sectionBySlug } from '@/lib/config';
import { isEmail } from '@/lib/util';
import { allow, clientIp } from '@/lib/ratelimit';

export type FormState = { ok?: boolean; error?: string; message?: string } | undefined;

/* ---------- Sign up (an account = a subscription: full archive + new articles by email) ---------- */
export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const name = String(fd.get('name') || '').trim().slice(0, 80) || null;
  const next = safeNext(fd.get('next'), '/');
  if (!isEmail(email)) return { error: 'Enter a valid email address.' };
  if (password.length < 8) return { error: 'Choose a password of at least 8 characters.' };
  if (!allow(`signup:${await clientIp()}`, 8, 60 * 60_000)) return { error: 'Too many attempts. Try again in a little while.' };
  const existing = await one<{ id: number; password_hash: string | null }>(`SELECT id, password_hash FROM users WHERE email=$1`, [email]);
  if (existing) {
    return { error: existing.password_hash
      ? 'There’s already an account with this email. Sign in instead.'
      : 'There’s already an account with this email. Use “Forgot password?” on the sign-in page to set a password.' };
  }
  const user = await one<{ id: number }>(
    `INSERT INTO users (email, name, password_hash, unsubscribe_token, source, email_pref) VALUES ($1,$2,$3,$4,'signup','all') RETURNING id`,
    [email, name, await hashPassword(password), randomToken(18)]);
  await createSession(user!.id);
  // Welcome email with a confirmation link (confirming unlocks commenting).
  const token = await createLoginToken(email, 'login', next);
  sendOne({ to: email, ...loginEmail(`${SITE.url}/auth/verify?t=${token}`, 'welcome') }).catch(() => {});
  redirect(next === '/' ? '/welcome' : `${next}${next.includes('?') ? '&' : '?'}welcome=1`);
}

/* ---------- Sign in ---------- */
export async function signInWithPassword(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const next = safeNext(fd.get('next'), '/');
  const ip = await clientIp();
  if (!allow(`login:${ip}`, 10, 15 * 60_000) || !allow(`login:${email}`, 8, 15 * 60_000)) return { error: 'Too many attempts. Wait 15 minutes and try again.' };
  const u = await one<User & { password_hash: string | null }>(`SELECT * FROM users WHERE email=$1`, [email]);
  if (!u || !(await checkPassword(password, u.password_hash))) {
    return { error: u && !u.password_hash ? 'This account doesn’t have a password yet. Click “Forgot password?” to set one.' : 'Wrong email or password.' };
  }
  if (u.banned) return { error: 'This account has been suspended.' };
  await createSession(u.id);
  redirect(u.role === 'admin' && next === '/' ? '/admin' : next);
}

export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  if (!isEmail(email)) return { error: 'Enter a valid email address.' };
  if (!allow(`reset:${email}`, 3, 30 * 60_000)) return { error: 'Too many requests. Wait a little while.' };
  const u = await one<{ id: number }>(`SELECT id FROM users WHERE email=$1 AND NOT banned`, [email]);
  if (u) {
    const token = await createLoginToken(email, 'reset');
    await sendOne({ to: email, ...loginEmail(`${SITE.url}/reset?t=${token}`, 'reset') });
  }
  return { ok: true, message: `If ${email} has an account, we've sent a reset link.` };
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get('token') || '');
  const password = String(fd.get('password') || '');
  if (password.length < 8) return { error: 'Use at least 8 characters.' };
  const t = await consumeLoginToken(token, 'reset');
  if (!t) return { error: 'This reset link has expired or was already used. Request a new one.' };
  const u = await one<{ id: number }>(`UPDATE users SET password_hash=$2 WHERE email=$1 RETURNING id`, [t.email, await hashPassword(password)]);
  if (!u) return { error: 'Account not found.' };
  await q(`DELETE FROM sessions WHERE user_id=$1`, [u.id]);
  await createSession(u.id, { verified: true });
  redirect('/account?reset=1');
}

export async function signOut() {
  await destroySession();
  redirect('/');
}

/* ---------- Account ---------- */
export async function updateAccount(_: FormState, fd: FormData): Promise<FormState> {
  const u = await currentUser(); if (!u) return { error: 'Sign in first.' };
  const name = String(fd.get('name') || '').trim().slice(0, 80) || null;
  const pref = String(fd.get('email_pref') || 'all');
  if (!['all', 'following', 'none'].includes(pref)) return { error: 'Invalid choice.' };
  await q(`UPDATE users SET name=$2, email_pref=$3, push_pref=$4 WHERE id=$1`, [u.id, name, pref, fd.get('push_pref') === 'on']);
  revalidatePath('/account');
  return { ok: true, message: 'Saved.' };
}
export async function setPassword(_: FormState, fd: FormData): Promise<FormState> {
  const u = await currentUser(); if (!u) return { error: 'Sign in first.' };
  const pw = String(fd.get('password') || '');
  if (pw.length < 8) return { error: 'Use at least 8 characters.' };
  const row = await one<{ password_hash: string | null }>(`SELECT password_hash FROM users WHERE id=$1`, [u.id]);
  if (row?.password_hash && !(await checkPassword(String(fd.get('current') || ''), row.password_hash))) return { error: 'Your current password is wrong.' };
  await q(`UPDATE users SET password_hash=$2 WHERE id=$1`, [u.id, await hashPassword(pw)]);
  return { ok: true, message: 'Password updated.' };
}
export async function deleteAccount(fd: FormData) {
  const u = await currentUser(); if (!u || u.role === 'admin') return;
  if (String(fd.get('confirm') || '').trim().toLowerCase() !== u.email) redirect('/account?delete=mismatch');
  await q(`DELETE FROM users WHERE id=$1`, [u.id]);
  await destroySession();
  redirect('/?deleted=1');
}

/* ---------- Reader tools ---------- */
export async function toggleSave(postId: number) {
  const u = await currentUser(); if (!u) return { error: 'signin' as const };
  const del = await q(`DELETE FROM saves WHERE user_id=$1 AND post_id=$2 RETURNING 1`, [u.id, postId]);
  if (!del.length) await q(`INSERT INTO saves (user_id, post_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [u.id, postId]);
  return { saved: !del.length };
}
export async function toggleFollow(section: string) {
  const u = await currentUser(); if (!u) return { error: 'signin' as const };
  if (!sectionBySlug(section)) return { error: 'bad' as const };
  const del = await q(`DELETE FROM follows WHERE user_id=$1 AND section=$2 RETURNING 1`, [u.id, section]);
  if (!del.length) await q(`INSERT INTO follows (user_id, section) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [u.id, section]);
  return { following: !del.length };
}

/* ---------- Comments (account required, appear instantly) ---------- */
export async function addComment(_: FormState, fd: FormData): Promise<FormState> {
  const u = await currentUser(); if (!u) return { error: 'Sign in to comment.' };
  const v = await one<{ email_verified_at: string | null }>(`SELECT email_verified_at FROM users WHERE id=$1`, [u.id]);
  if (!v?.email_verified_at && u.role !== 'admin') return { error: 'Confirm your email first: click the link in the welcome email we sent you.' };
  const postId = Number(fd.get('post_id'));
  const parentId = Number(fd.get('parent_id')) || null;
  const body = String(fd.get('body') || '').trim().replace(/\n{3,}/g, '\n\n');
  if (body.length < 2) return { error: 'Write something first.' };
  if (body.length > 4000) return { error: 'Comments are limited to 4,000 characters.' };
  if (!allow(`c:${u.id}`, 6, 10 * 60_000)) return { error: 'You’re commenting too fast. Wait a few minutes.' };
  if ((body.match(/https?:\/\//g) || []).length > 2) return { error: 'Comments can include at most two links.' };
  const post = await one<{ slug: string }>(`SELECT slug FROM posts WHERE id=$1 AND status='published'`, [postId]);
  if (!post) return { error: 'Article not found.' };
  if (parentId) {
    const parent = await one(`SELECT 1 FROM comments WHERE id=$1 AND post_id=$2 AND parent_id IS NULL`, [parentId, postId]);
    if (!parent) return { error: 'You can only reply to top-level comments.' };
  }
  await q(`INSERT INTO comments (post_id, user_id, parent_id, body) VALUES ($1,$2,$3,$4)`, [postId, u.id, parentId, body]);
  revalidatePath(`/a/${post.slug}`);
  return { ok: true };
}
export async function deleteComment(id: number) {
  const u = await currentUser(); if (!u) return;
  const c = await one<{ slug: string }>(
    `UPDATE comments c SET deleted_at=now() FROM posts p WHERE c.id=$1 AND p.id=c.post_id AND (c.user_id=$2 OR $3) RETURNING p.slug`,
    [id, u.id, u.role === 'admin']);
  if (c) revalidatePath(`/a/${c.slug}`);
}
