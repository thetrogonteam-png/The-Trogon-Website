import 'server-only';
import { q, one } from './db';


import { cleanBrief, briefWhen, type DayPart } from './briefClean';
export type Brief = { id: number; title: string; body: string; published_at: string; source: string; day_part: DayPart | null; when: string; day: string; dayLabel: string };
/** Every brief, old or new, is shown cleaned, with its 'Tuesday Morning' label. */
const tidy = (b: Brief): Brief => {
  const c = cleanBrief(b.body);
  const part: DayPart = b.day_part ?? c.part ?? (Number(new Date(b.published_at).toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Jerusalem' })) < 12 ? 'morning' : 'afternoon');
  const day = new Date(b.published_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const dayLabel = new Date(b.published_at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Jerusalem' });
  return { ...b, body: c.body, day_part: part, when: briefWhen(b.published_at, part), day, dayLabel };
};
/** Newest first; briefs for the same date and time of day follow the order chosen when publishing. */
export const BRIEF_ORDER = 'published_at DESC, slot_order DESC, id DESC';
export const latestBriefs = async (n = 8, offset = 0) => (await q<Brief>(`SELECT * FROM briefs ORDER BY ${BRIEF_ORDER} LIMIT $1 OFFSET $2`, [n, offset])).map(tidy);
/** How many briefs come before this one on the briefs page (to find which page it's on). */
export const briefRank = async (id: number) => { const r = await one<{ n: string }>(`SELECT n FROM (SELECT id, row_number() OVER (ORDER BY ${BRIEF_ORDER}) - 1 AS n FROM briefs) t WHERE id=$1`, [id]); return r ? Number(r.n) : null; };
export { briefHref } from './briefClean';
export const briefById = async (id: number) => { const b = await one<Brief>(`SELECT * FROM briefs WHERE id=$1`, [id]); return b ? tidy(b) : null; };
export const countBriefs = async () => Number((await one<{ n: string }>(`SELECT count(*) n FROM briefs`))?.n || 0);

export { briefHtml } from './briefClean';

/** Briefs matching a search (whole or partial words), newest best matches first. */
export async function searchBriefs(text: string, opts: { since?: string; limit?: number; sort?: 'relevance' | 'newest' } = {}) {
  const { searchTerms } = await import('./posts');
  const terms = searchTerms(text); if (!terms) return [];
  const sinceDays = { week: 7, month: 31, year: 366 }[opts.since || ''];
  const doc = `to_tsvector('english', title || ' ' || body)`;
  // relevance: words in the title count most; a brief that matches only part of a word still ranks, just lower; ties go to the newest
  const rank = `(ts_rank_cd(setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', body), 'B'), to_tsquery('english', $1), 32)
    + CASE WHEN title ILIKE ALL($2::text[]) AND cardinality($2::text[]) > 0 THEN 0.5 ELSE 0 END)`;
  const order = opts.sort === 'newest' ? BRIEF_ORDER : `${rank} DESC, ${BRIEF_ORDER}`;
  const rows = await q<Brief & { snippet: string }>(
    `SELECT *, ts_headline('english', replace(body, '*', ''), to_tsquery('english', $1), 'MaxWords=22,MinWords=10,StartSel="\u0001",StopSel="\u0002"') AS snippet
     FROM briefs WHERE (${doc} @@ to_tsquery('english', $1) OR (cardinality($2::text[]) > 0 AND NOT EXISTS (SELECT 1 FROM unnest($2::text[]) w WHERE NOT (title || ' ' || body ILIKE w))))
     ${sinceDays ? `AND published_at > now() - interval '${sinceDays} days'` : ''}
     ORDER BY ${order} LIMIT $3`, [terms.ts, terms.like, opts.limit ?? 10]);
  return rows.map(r => ({ ...tidy(r), snippet: r.snippet.replace(/[•]/g, ' ').split(/\n+/).map(l => l.trim()).filter(Boolean).join(' · ') }));
}
