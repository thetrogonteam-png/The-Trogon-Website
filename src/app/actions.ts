'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import {
  currentUser, createSession, destroySession, createLoginToken, consumeLoginToken,
  checkPassword, hashPassword, safeNext, randomToken, type User,
} from '@/lib/auth';
import { sendOne, loginEmail, welcomeEmail } from '@/lib/email';
import { getSettings } from '@/lib/settings';
import { latestForEmail } from '@/lib/newsletter';
import { SITE, sectionBySlug } from '@/lib/config';
import { isEmail } from '@/lib/util';
import { allow, clientIp } from '@/lib/ratelimit';

export type FormState = { ok?: boolean; error?: string; message?: string; done?: string } | undefined;

/* ---------- Sign up (an account = a subscription: full archive + new articles by email) ---------- */
export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const name = String(fd.get('name') || '').trim().slice(0, 80) || null;
  const next = safeNext(fd.get('next'), '/');
  if (!isEmail(email)) return { error: 'Enter a valid email address.' };
  if (password.length < 8) return { error: 'Choose a password of at least 8 characters.' };
  if (!allow(`signup:${await clientIp()}`, 8, 60 * 60_000)) return { error: 'Too many attempts. Try again in a little while.' };
  const existing = await one<{ id: number; password_hash: string | null; banned: boolean }>(`SELECT id, password_hash, banned FROM users WHERE email=$1`, [email]);
  if (existing?.password_hash) return { error: 'There’s already an account with this email. Sign in instead.' };
  if (existing?.banned) return { error: 'This email can’t be used to sign up.' };
  // Someone already on the email list (added or imported in the dashboard) makes their account the same way as anyone else:
  // their existing row gets the password, so their email settings carry over and account history starts now.
  const user = existing
    ? await one<{ id: number }>(`UPDATE users SET password_hash=$2, name=COALESCE($3, name), signed_up_at=now() WHERE id=$1 RETURNING id`, [existing.id, await hashPassword(password), name])
    : await one<{ id: number }>(
      `INSERT INTO users (email, name, password_hash, unsubscribe_token, source, email_pref, signed_up_at) VALUES ($1,$2,$3,$4,'signup','all',now()) RETURNING id`,
      [email, name, await hashPassword(password), randomToken(18)]);
  await createSession(user!.id);
  // The welcome email (edited in Dashboard → Accounts). Only people who sign up themselves get it.
  const w = await getSettings();
  // Wait for it to go out: on Vercel, work left running after the reply can be cut off.
  await sendOne({ to: email, ...welcomeEmail({ subject: w.welcomeSubject, heading: w.welcomeHeading, body: w.welcomeBody }, name, await latestForEmail()) })
    .then(r => { if (r.failed) console.error('[signup] welcome email failed for', email); }).catch(e => console.error('[signup] welcome email error', e));
  // back to the page they came from, at the top: a fresh address makes the browser start at the top (the marker is removed on arrival)
  const [path, hash = ''] = next.split('#');
  redirect(`${path}${path.includes('?') ? '&' : '?'}joined=1${hash ? '#' + hash : ''}`);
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
    return { error: u && !u.password_hash ? 'There’s no account with this email yet. Sign up to make one.' : 'Wrong email or password.' };
  }
  if (u.banned) return { error: 'This account has been suspended.' };
  await createSession(u.id);
  redirect(u.role === 'admin' && next === '/' ? '/admin' : next);
}

export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  if (!isEmail(email)) return { error: 'Enter a valid email address.' };
  if (!allow(`reset:${email}`, 3, 30 * 60_000)) return { error: 'Too many requests. Wait a little while.' };
  const u = await one<{ id: number; password_hash: string | null }>(`SELECT id, password_hash FROM users WHERE email=$1 AND NOT banned`, [email]);
  if (u) {
    const token = await createLoginToken(email, 'reset');
    // someone on the email list without an account yet gets a link to finish making one
    await sendOne({ to: email, ...loginEmail(`${SITE.url}/reset?t=${token}`, u.password_hash ? 'reset' : 'finish') });
  }
  return { ok: true, message: `If ${email} has an account, we've sent a reset link.` };
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get('token') || '');
  const password = String(fd.get('password') || '');
  if (password.length < 8) return { error: 'Use at least 8 characters.' };
  const t = await consumeLoginToken(token, 'reset');
  if (!t) return { error: 'This reset link has expired or was already used. Request a new one.' };
  const before = await one<{ id: number; name: string | null; had: boolean }>(`SELECT id, name, password_hash IS NOT NULL AS had FROM users WHERE email=$1`, [t.email]);
  if (!before) return { error: 'Account not found.' };
  await q(`UPDATE users SET password_hash=$2, signed_up_at=COALESCE(signed_up_at, now()) WHERE id=$1`, [before.id, await hashPassword(password)]);
  await q(`DELETE FROM sessions WHERE user_id=$1`, [before.id]);
  await createSession(before.id, { verified: true });
  if (before.had) redirect('/account?reset=1');
  // this finished making their account: same as signing up (welcome email, then the welcome bar)
  const w = await getSettings();
  await sendOne({ to: t.email, ...welcomeEmail({ subject: w.welcomeSubject, heading: w.welcomeHeading, body: w.welcomeBody }, before.name, await latestForEmail()) }).catch(e => console.error('[reset] welcome email error', e));
  redirect('/?joined=1');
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
  await q(`UPDATE users SET name=$2, email_pref=$3 WHERE id=$1`, [u.id, name, pref]);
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

