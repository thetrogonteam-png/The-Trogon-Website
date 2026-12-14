'use server';
import { cleanBrief, PART_TIME, type DayPart } from '@/lib/briefClean';
import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { q, one } from '@/lib/db';
import { adminOrNull } from '@/lib/auth';
import { invalidateFree } from '@/lib/posts';
import { setSettings } from '@/lib/settings';
import { sendPostEmail } from '@/lib/newsletter';
import { DEFAULT_WELCOME } from '@/lib/standing';

async function guard() { const a = await adminOrNull(); if (!a) throw new Error('Not allowed'); return a; }

export async function togglePin(id: number) {
  await guard();
  const p = await one<{ pinned: boolean }>(`SELECT pinned FROM posts WHERE id=$1`, [id]);
  await q(`UPDATE posts SET pinned=false WHERE pinned`);
  if (p && !p.pinned) await q(`UPDATE posts SET pinned=true WHERE id=$1`, [id]);
  revalidatePath('/admin/posts'); revalidatePath('/');
}
export async function deletePost(id: number) {
  await guard();
  await q(`DELETE FROM posts WHERE id=$1`, [id]);
  invalidateFree(); revalidatePath('/admin/posts');
}
export async function unpublishPost(id: number) {
  await guard();
  await q(`UPDATE posts SET status='draft', pinned=false, updated_at=now() WHERE id=$1`, [id]);
  invalidateFree(); revalidatePath('/admin/posts');
}
export async function duplicatePost(id: number) {
  await guard();
  const r = await one<{ id: number }>(`INSERT INTO posts (slug, title, subtitle, section, content_json, content_html, cover_image, cover_caption)
    SELECT 'draft-' || substr(md5(random()::text), 1, 10), title || ' (copy)', subtitle, section, content_json, content_html, cover_image, cover_caption FROM posts WHERE id=$1 RETURNING id`, [id]);
  if (r) redirect(`/admin/posts/${r.id}`);
}
export async function sendTestEmail(id: number) {
  const a = await guard();
  await sendPostEmail(id, { testTo: a.email });
  return { ok: true, to: a.email };
}

/* Subscribers */
export async function setBanned(userId: number, banned: boolean) {
  await guard();
  await q(`UPDATE users SET banned=$2 WHERE id=$1 AND role<>'admin'`, [userId, banned]);
  if (banned) await q(`DELETE FROM sessions WHERE user_id=$1`, [userId]);
  revalidatePath('/admin/subscribers');
}
export async function setComp(userId: number, comp: boolean) {
  await guard();
  await q(`UPDATE users SET plan=$2 WHERE id=$1 AND role<>'admin'`, [userId, comp ? 'comp' : 'free']);
  revalidatePath('/admin/subscribers');
}
export async function removeSubscriber(userId: number) {
  await guard();
  await q(`DELETE FROM users WHERE id=$1 AND role<>'admin'`, [userId]);
  revalidatePath('/admin/subscribers');
}
export async function addSubscribers(fd: FormData) {
  await guard();
  const emails = String(fd.get('emails') || '').split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e));
  // added people get new articles by email; nobody is notified that they were added
  let added = 0;
  for (const e of new Set(emails)) added += (await q(`INSERT INTO users (email, unsubscribe_token, source, email_pref) VALUES ($1,$2,'manual','all') ON CONFLICT (email) DO NOTHING RETURNING id`, [e, crypto.randomBytes(18).toString('base64url')])).length;
  revalidatePath('/admin/subscribers');
  redirect(`/admin/subscribers?added=${added}`);
}

export async function deleteImportedSubscribers() {
  await guard();
  await q(`DELETE FROM users WHERE source='substack' AND role<>'admin'`);
  revalidatePath('/admin/subscribers');
  redirect('/admin/subscribers');
}


/* Briefs */
export async function saveBrief(fd: FormData) {
  await guard();
  const id = Number(fd.get('id')) || null;
  const title = String(fd.get('title') || '').trim().slice(0, 200);
  const c = cleanBrief(String(fd.get('body') || ''));
  const body = c.body;
  // The day comes from the date line (or the date field); the time is just "Morning" or "Afternoon".
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(fd.get('date'))) ? String(fd.get('date')) : c.date;
  const part: DayPart = fd.get('part') === 'afternoon' ? 'afternoon' : fd.get('part') === 'morning' ? 'morning' : c.part ?? 'morning';
  if (!title || !body) redirect('/admin/briefs?e=1');
  const at = date ? `${date} ${PART_TIME[part]}` : null;
  let saved = id;
  if (id) await q(`UPDATE briefs SET title=$2, body=$3, day_part=$5, published_at=COALESCE($4::timestamp AT TIME ZONE 'Asia/Jerusalem', published_at) WHERE id=$1`, [id, title, body, at, part]);
  else saved = (await one<{ id: number }>(`INSERT INTO briefs (title, body, day_part, published_at, slot_order) VALUES ($1,$2,$4,COALESCE($3::timestamp AT TIME ZONE 'Asia/Jerusalem', now()),
    COALESCE((SELECT max(slot_order) + 1 FROM briefs WHERE published_at = COALESCE($3::timestamp AT TIME ZONE 'Asia/Jerusalem', now())), 0)) RETURNING id`, [title, body, at, part]))!.id;
  // another brief for the same date and time of day: put this one where it was asked to go (0 = shown first)
  const pos = fd.get('pos');
  if (saved && pos !== null && pos !== '') {
    const others = await q<{ id: number }>(`SELECT id FROM briefs WHERE published_at = (SELECT published_at FROM briefs WHERE id=$1) AND id<>$1 ORDER BY slot_order DESC, id DESC`, [saved]);
    const order = others.map(o => o.id); order.splice(Math.max(0, Math.min(order.length, Number(pos) || 0)), 0, saved);
    for (let i = 0; i < order.length; i++) await q(`UPDATE briefs SET slot_order=$2 WHERE id=$1`, [order[i], order.length - i]);
  }
  revalidatePath('/admin/briefs'); revalidatePath('/'); revalidatePath('/briefs');
  redirect(`/admin/briefs?saved=${id ? 'edit' : 'new'}`);
}
/** Briefs already posted for a date and time of day, in the order they're shown (for "which goes first?"). */
export async function briefsInSlot(date: string, part: DayPart, exceptId?: number) {
  await guard();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  return q<{ id: number; title: string }>(`SELECT id, title FROM briefs WHERE published_at = $1::timestamp AT TIME ZONE 'Asia/Jerusalem' AND id <> $2 ORDER BY slot_order DESC, id DESC`, [`${date} ${PART_TIME[part === 'afternoon' ? 'afternoon' : 'morning']}`, exceptId ?? 0]);
}
export async function deleteBrief(id: number) {
  await guard();
  await q(`DELETE FROM briefs WHERE id=$1`, [id]);
  revalidatePath('/admin/briefs');
}

/* Settings */
export async function saveSettings(fd: FormData) {
  await guard();
  await setSettings({
    whatsappUrl: String(fd.get('whatsappUrl') || '').trim(),
    contactEmail: String(fd.get('contactEmail') || '').trim(),
    briefsTitle: String(fd.get('briefsTitle') || '').trim() || 'Middle East Briefs',
    paidPlansEnabled: fd.get('paidPlansEnabled') === 'on',
    articleIntro: String(fd.get('articleIntro') ?? '').trim().slice(0, 3000),
    articleOutro: String(fd.get('articleOutro') ?? '').trim().slice(0, 3000),
  });
  invalidateFree();
  redirect('/admin/settings?saved=1');
}
export async function saveWelcomeEmail(fd: FormData) {
  await guard();
  const reset = fd.get('reset') === '1';
  await setSettings(reset ? { welcomeSubject: DEFAULT_WELCOME.subject, welcomeHeading: DEFAULT_WELCOME.heading, welcomeBody: DEFAULT_WELCOME.body } : {
    welcomeSubject: String(fd.get('welcomeSubject') || '').trim().slice(0, 200) || DEFAULT_WELCOME.subject,
    welcomeHeading: String(fd.get('welcomeHeading') || '').trim().slice(0, 200) || DEFAULT_WELCOME.heading,
    welcomeBody: String(fd.get('welcomeBody') ?? '').trim().slice(0, 5000) || DEFAULT_WELCOME.body,
  });
  revalidatePath('/admin/subscribers');
  redirect('/admin/subscribers?welcome=saved#welcome');
}
/** Sends the welcome email to the signed-in admin, and reports exactly what Resend said. */
export async function testWelcomeEmail(_: unknown, fd: FormData): Promise<string> {
  const me = await guard();
  const { sendOne, welcomeEmail, emailConfigured } = await import('@/lib/email');
  if (!emailConfigured()) return 'Email sending isn’t connected: RESEND_API_KEY is missing in Vercel (redeploy after adding it).';
  const w = { subject: String(fd.get('welcomeSubject') || ''), heading: String(fd.get('welcomeHeading') || ''), body: String(fd.get('welcomeBody') || '') };
  const { latestForEmail } = await import('@/lib/newsletter');
  const r = await sendOne({ to: me.email, ...welcomeEmail(w, me.name, await latestForEmail()) });
  if (r.ok) return `Sent to ${me.email}. If it isn’t in your inbox within a minute, check Spam and Promotions.`;
  const e = r.error || '';
  if (/domain is not verified|not verified/i.test(e)) return `Resend refused it: thetrogon.com isn’t verified yet. Open Resend → Domains and click “Verify DNS Records”. (${e.slice(0, 200)})`;
  if (/api key is invalid|401|403/i.test(e)) return `Resend refused it: the API key was rejected. Check RESEND_API_KEY in Vercel. (${e.slice(0, 200)})`;
  return `Resend refused it: ${e.slice(0, 300)}`;
}
export async function newBriefKey() {
  await guard();
  const key = 'trg_' + crypto.randomBytes(24).toString('base64url');
  await q(`INSERT INTO settings (key, value) VALUES ('briefApiKey', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify(key)]);
  revalidatePath('/admin/settings');
}

/* Pages */
export async function createPage(fd: FormData) {
  await guard();
  const title = String(fd.get('title') || '').trim();
  if (!title) redirect('/admin/pages');
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'page';
  await q(`INSERT INTO pages (slug, title, sort) VALUES ($1,$2,99) ON CONFLICT (slug) DO NOTHING`, [slug, title]);
  redirect(`/admin/pages/${slug}`);
}
export async function deletePage(slug: string) {
  await guard();
  await q(`DELETE FROM pages WHERE slug=$1`, [slug]);
  revalidatePath('/admin/pages');
}
