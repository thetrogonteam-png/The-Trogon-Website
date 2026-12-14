import { NextResponse } from 'next/server';
import { search, lockedSet } from '@/lib/posts';
import { searchBriefs } from '@/lib/briefs';
import { currentUser } from '@/lib/auth';
import { sectionBySlug, sectionName } from '@/lib/config';

export const dynamic = 'force-dynamic';
/** Live results for the header search box. Snippet highlights are wrapped in \u0001…\u0002. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const qText = (sp.get('q') || '').slice(0, 200);
  const section = sectionBySlug(sp.get('section') || '') ? sp.get('section')! : undefined;
  const since = ['week', 'month', 'year'].includes(sp.get('since') || '') ? sp.get('since')! : undefined;
  const sort = sp.get('sort') === 'newest' ? 'newest' : 'relevance';
  const offset = Math.max(0, Math.min(500, Number(sp.get('offset')) || 0));
  if (qText.trim().length < 2 && !section && !since) return NextResponse.json({ rows: [], total: 0, briefs: [] });
  const [user, res, briefs] = await Promise.all([currentUser(), search({ q: qText, section, since, sort, limit: 8, offset, marks: true }),
    offset === 0 && !section && qText.trim().length >= 2 ? searchBriefs(qText, { since, sort, limit: 10 }) : Promise.resolve([])]);
  const locked = await lockedSet(res.rows, user);
  return NextResponse.json({
    total: res.total,
    briefs: briefs.map(b => ({ id: b.id, title: b.title, when: b.when, snippet: b.snippet })),
    rows: res.rows.map(r => ({ slug: r.slug, title: r.title, section: sectionName(r.section), published_at: r.published_at, locked: locked.has(r.id), snippet: r.snippet || r.subtitle || '' })),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
