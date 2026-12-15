import 'server-only';
import { after } from 'next/server';
import { q, one } from './db';
import { SITE, sectionBySlug } from './config';
import type { User } from './auth';

export type PostTeaser = {
  id: number; slug: string; title: string; subtitle: string; section: string; extra_sections?: string[]; thumb: string | null;
  published_at: string; pinned: boolean; head: string; cover_caption?: string | null;
};
export type Post = PostTeaser & {
  content_html: string; content_json: any; cover_image: string | null; cover_caption: string | null;
  status: 'draft' | 'scheduled' | 'published'; scheduled_at: string | null; updated_at: string; created_at: string;
  seo_title: string | null; seo_description: string | null; social_image: string | null;
  send_email: boolean; send_push: boolean; email_sent_at: string | null; push_sent_at: string | null; paid_only: boolean; source: string; source_id: string | null; display_date: string | null; cover_credit: string | null; issue_number: number | null;
};

// The thumbnail is the preview image chosen when publishing, else the lead image, else the first picture.
// The lead image's caption only goes with it when the thumbnail is that same image.
const teaser = (a = '') => `${a}id, ${a}slug, ${a}title, ${a}subtitle, ${a}section, ${a}extra_sections, ${a}published_at, ${a}pinned,
  NULL::text AS cover_caption,
  COALESCE(${a}social_image, substring(${a}content_html from '<img[^>]*src="([^"]+)"'), ${a}cover_image) AS thumb,
  left(${a}content_html, 1500) AS head`;
const TEASER = teaser();

let lastPromote = 0;
/** Publishes scheduled posts whose time has come. Cheap, throttled; the background worker also does this. */
export async function promoteDue(force = false) {
  if (!force && Date.now() - lastPromote < 20_000) return [];
  lastPromote = Date.now();
  const rows = await q<{ id: number }>(`UPDATE posts SET email_queued_at=CASE WHEN send_email AND email_sent_at IS NULL THEN now() ELSE email_queued_at END,
    status='published', posted_at=scheduled_at, published_at=CASE WHEN display_date IS NOT NULL THEN (display_date + time '12:00') AT TIME ZONE 'America/New_York' ELSE scheduled_at END, updated_at=now()
    WHERE status='scheduled' AND scheduled_at <= now() RETURNING id`);
  if (rows.length) {
    invalidateFree();
    if (!force) {
      try { after(async () => { const { runJobs } = await import('./newsletter'); await runJobs(); }); } catch { /* not in a request */ }
    }
  }
  return rows;
}

export async function latest(limit = 30, offset = 0, section?: string) {
  await promoteDue();
  return q<PostTeaser>(`SELECT ${TEASER} FROM posts WHERE status='published' ${section ? 'AND (section=$3 OR $3 = ANY(extra_sections))' : ''}
    ORDER BY published_at DESC LIMIT $1 OFFSET $2`, section ? [limit, offset, section] : [limit, offset]);
}
export async function countPublished(section?: string) {
  const r = await one<{ n: string }>(`SELECT count(*) n FROM posts WHERE status='published' ${section ? 'AND (section=$1 OR $1 = ANY(extra_sections))' : ''}`, section ? [section] : []);
  return Number(r?.n || 0);
}
export async function lead() {
  await promoteDue();
  return one<PostTeaser>(`SELECT ${TEASER} FROM posts WHERE status='published' ORDER BY pinned DESC, published_at DESC LIMIT 1`);
}
export async function bySlug(slug: string) {
  await promoteDue();
  return one<Post>(`SELECT *, COALESCE(social_image, substring(content_html from '<img[^>]*src="([^"]+)"'), cover_image) AS thumb, '' AS head FROM posts WHERE slug=$1`, [slug]);
}
export async function related(p: { id: number; section: string }, n = 4) {
  return q<PostTeaser>(`SELECT ${TEASER} FROM posts WHERE status='published' AND id<>$1
    ORDER BY (section=$2 OR $2 = ANY(extra_sections)) DESC, published_at DESC LIMIT $3`, [p.id, p.section, n]);
}
export async function popular(days = 14, n = 5) {
  return q<PostTeaser & { views: number }>(`SELECT ${teaser('p.')}, v.views FROM posts p
    JOIN (SELECT post_id, count(*)::int views FROM events WHERE kind='view' AND day > CURRENT_DATE - $1::int GROUP BY post_id) v ON v.post_id=p.id
    WHERE p.status='published' ORDER BY v.views DESC LIMIT $2`, [days, n]).catch(() => []);
}

/* ---------- The account wall ---------- */
let freeCache: { at: number; ids: Set<number> } | null = null;
/** The three newest articles (Announcements excluded) are open to everyone. */
export async function freeIds() {
  if (freeCache && Date.now() - freeCache.at < 15_000) return freeCache.ids;
  const rows = await q<{ id: number }>(`SELECT id FROM posts WHERE status='published' AND section <> 'announcements'
    ORDER BY published_at DESC LIMIT $1`, [SITE.freeLatestCount]);
  freeCache = { at: Date.now(), ids: new Set(rows.map(r => r.id)) };
  return freeCache.ids;
}
export function invalidateFree() { freeCache = null; }

export type Access = { open: boolean; reason: 'free-latest' | 'always-free' | 'subscriber' | 'admin' | 'needs-account' | 'needs-paid' };
export async function access(post: Pick<Post, 'id' | 'section' | 'paid_only' | 'status'>, user: User | null, paidEnabled = false): Promise<Access> {
  if (user?.role === 'admin') return { open: true, reason: 'admin' };
  if (post.paid_only && paidEnabled) {
    return user && (user.plan === 'paid' || user.plan === 'comp') ? { open: true, reason: 'subscriber' } : { open: false, reason: 'needs-paid' };
  }
  if (sectionBySlug(post.section)?.alwaysFree) return { open: true, reason: 'always-free' };
  if ((await freeIds()).has(post.id)) return { open: true, reason: 'free-latest' };
  if (user) return { open: true, reason: 'subscriber' };
  return { open: false, reason: 'needs-account' };
}
/** Which teaser ids are locked for this reader (for the small lock label on cards). */
export async function lockedSet(posts: { id: number; section: string }[], user: User | null) {
  if (user) return new Set<number>();
  const free = await freeIds();
  return new Set(posts.filter(p => !free.has(p.id) && !sectionBySlug(p.section)?.alwaysFree).map(p => p.id));
}

/* ---------- Search ---------- */
/** Splits a search into words. Each word also matches as a prefix, so results appear while a word is still being typed. */
export function searchTerms(text: string) {
  const words = (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).slice(0, 8);
  return words.length ? { ts: words.map(w => `${w}:*`).join(' & '), like: words.filter(w => w.length >= 3).map(w => `%${w}%`) } : null; // very short bits only match word starts
}

export async function search(opts: { q: string; section?: string; since?: string; sort?: 'relevance' | 'newest'; limit?: number; offset?: number; marks?: boolean }) {
  const params: unknown[] = [];
  const where = [`status='published'`];
  let rank = '0', tsq = '';
  const terms = searchTerms(opts.q);
  if (terms) {
    params.push(terms.ts); tsq = `to_tsquery('english', $${params.length})`;
    params.push(terms.like); const like = `$${params.length}::text[]`;
    // full or partial words, matched against the search index, or anywhere in the headline and text
    where.push(`(search @@ ${tsq} OR (cardinality(${like}) > 0 AND NOT EXISTS (SELECT 1 FROM unnest(${like}) w WHERE NOT (title || ' ' || content_html ILIKE w))))`);
    rank = `(ts_rank(search, ${tsq}) + CASE WHEN NOT EXISTS (SELECT 1 FROM unnest(${like}) w WHERE NOT (title ILIKE w)) THEN 1 ELSE 0 END)`;
  }
  if (opts.section) { params.push(opts.section); where.push(`(section=$${params.length} OR $${params.length} = ANY(extra_sections))`); }
  const sinceDays = { week: 7, month: 31, year: 366 }[opts.since || ''];
  if (sinceDays) where.push(`published_at > now() - interval '${sinceDays} days'`);
  const order = opts.sort === 'newest' || !terms ? 'published_at DESC' : `${rank} DESC, published_at DESC`;
  params.push(opts.limit ?? 20, opts.offset ?? 0);
  const snippet = terms
    ? `ts_headline('english', regexp_replace(regexp_replace(content_html, '</?(strong|em|b|i|u|s|a|span|mark|sub)(\\s[^>]*)?>', '', 'g'), '<[^>]+>', ' ', 'g'), ${tsq}, 'MaxWords=24,MinWords=12,StartSel="\u0001",StopSel="\u0002"') AS snippet`
    : `'' AS snippet`;
  const rows = await q<PostTeaser & { snippet: string; total: string }>(
    `SELECT ${TEASER}, ${snippet}, count(*) OVER() AS total FROM posts WHERE ${where.join(' AND ')}
     ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  return { rows, total: Number(rows[0]?.total || 0) };
}

export async function archiveIndex() {
  return q<{ id: number; slug: string; title: string; section: string; published_at: string }>(
    `SELECT id, slug, title, section, published_at FROM posts WHERE status='published' ORDER BY published_at DESC`);
}
