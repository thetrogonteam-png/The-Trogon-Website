import 'server-only';
import { q, one } from './db';

export async function overview(days = 30) {
  return one<{ views: number; visitors: number; reads: number; subs: number; new_subs: number; prev_views: number; prev_new_subs: number }>(`SELECT
    (SELECT count(*)::int FROM events WHERE kind='view' AND day > CURRENT_DATE - $1::int) views,
    (SELECT count(DISTINCT visitor)::int FROM events WHERE kind='view' AND day > CURRENT_DATE - $1::int) visitors,
    (SELECT count(*)::int FROM events WHERE kind='read' AND day > CURRENT_DATE - $1::int) reads,
    (SELECT count(*)::int FROM users WHERE role IN ('reader','admin') AND NOT banned AND password_hash IS NOT NULL) subs,
    (SELECT count(*)::int FROM users WHERE role IN ('reader','admin') AND signed_up_at > now() - ($1::int * interval '1 day')) new_subs,
    (SELECT count(*)::int FROM events WHERE kind='view' AND day <= CURRENT_DATE - $1::int AND day > CURRENT_DATE - 2 * $1::int) prev_views,
    (SELECT count(*)::int FROM users WHERE role IN ('reader','admin') AND signed_up_at <= now() - ($1::int * interval '1 day') AND signed_up_at > now() - (2 * $1::int * interval '1 day')) prev_new_subs`, [days]);
}
export async function dailyViews(days = 30, postId?: number) {
  return q<{ day: string; views: number }>(`SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(v.n, 0)::int AS views
    FROM generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, interval '1 day') d
    LEFT JOIN (SELECT day, count(*) n FROM events WHERE kind='view' ${postId ? 'AND post_id=$2' : ''} GROUP BY day) v ON v.day = d::date ORDER BY d`, postId ? [days, postId] : [days]);
}
export async function dailySubs(days = 30) {
  // total: accounts. everyone: accounts plus people on the email list without an account (counted from the day they were added)
  return q<{ day: string; total: number; everyone: number }>(`SELECT to_char(d, 'YYYY-MM-DD') AS day,
    (SELECT count(*)::int FROM users WHERE role IN ('reader','admin') AND signed_up_at < d + interval '1 day') AS total,
    (SELECT count(*)::int FROM users WHERE (role IN ('reader','admin') AND signed_up_at < d + interval '1 day') OR (password_hash IS NULL AND created_at < d + interval '1 day')) AS everyone
    FROM generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, interval '1 day') d ORDER BY d`, [days]);
}
export async function topPosts(days = 30, n = 10) {
  return q<{ id: number; slug: string; title: string; published_at: string; views: number; reads: number }>(`SELECT p.id, p.slug, p.title, p.published_at,
    count(*) FILTER (WHERE e.kind='view')::int views, count(*) FILTER (WHERE e.kind='read')::int reads
    FROM events e JOIN posts p ON p.id=e.post_id WHERE e.day > CURRENT_DATE - $1::int GROUP BY p.id ORDER BY views DESC LIMIT $2`, [days, n]);
}
export async function referrers(days = 30, postId?: number) {
  // people, not page loads: each visitor counts once per source per day. The site's own addresses count as direct.
  return q<{ referrer: string; n: number }>(`SELECT src AS referrer, count(DISTINCT (visitor, day))::int n FROM (
      SELECT CASE WHEN referrer IS NULL OR referrer ~* '(^|\\.)thetrogon\\.com$|\\.vercel\\.app$|(^|\\.)vercel\\.com$' THEN 'Direct / email' ELSE referrer END src, visitor, day
      FROM events WHERE kind='view' AND day > CURRENT_DATE - $1::int ${postId ? 'AND post_id=$2' : ''}) e
    GROUP BY 1 ORDER BY n DESC LIMIT 10`, postId ? [days, postId] : [days]);
}
export async function postStats(postId: number) {
  return one<{ views: number; visitors: number; reads: number; saves: number; emailed: number; email_sent_at: string | null }>(`SELECT
    (SELECT count(*)::int FROM events WHERE post_id=$1 AND kind='view') views,
    (SELECT count(DISTINCT visitor)::int FROM events WHERE post_id=$1 AND kind='view') visitors,
    (SELECT count(*)::int FROM events WHERE post_id=$1 AND kind='read') reads,
    (SELECT count(*)::int FROM saves WHERE post_id=$1) saves,
    (SELECT COALESCE(sum(sent),0)::int FROM email_sends WHERE post_id=$1) emailed,
    (SELECT email_sent_at FROM posts WHERE id=$1) email_sent_at`, [postId]);
}
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
export function delta(now: number, prev: number) {
  if (!prev) return now ? 'New this period' : '';
  const d = Math.round(((now - prev) / prev) * 100);
  return `${d >= 0 ? '+' : ''}${d}% vs previous period`;
}
