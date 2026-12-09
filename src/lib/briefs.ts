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
export const latestBriefs = async (n = 8, offset = 0) => (await q<Brief>(`SELECT * FROM briefs ORDER BY published_at DESC LIMIT $1 OFFSET $2`, [n, offset])).map(tidy);
export const briefById = async (id: number) => { const b = await one<Brief>(`SELECT * FROM briefs WHERE id=$1`, [id]); return b ? tidy(b) : null; };
export const countBriefs = async () => Number((await one<{ n: string }>(`SELECT count(*) n FROM briefs`))?.n || 0);

export { briefHtml } from './briefClean';
/** Briefs just before and after one, for the single-brief page. */
export const nearbyBriefs = async (b: Brief, n = 4) => (await q<Brief>(`SELECT * FROM briefs WHERE id<>$1 ORDER BY abs(extract(epoch FROM published_at - $2::timestamptz)) LIMIT $3`, [b.id, b.published_at, n])).map(tidy).sort((x, y) => +new Date(y.published_at) - +new Date(x.published_at));
