import Link from 'next/link';
import { Header } from '@/components/Header';
import { Story } from '@/components/Story';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { SECTIONS } from '@/lib/config';
import type { PostTeaser } from '@/lib/posts';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'For you', robots: { index: false } };
export default async function ForYou() {
  const u = await requireUser('/for-you');
  const follows = (await q<{ section: string }>(`SELECT section FROM follows WHERE user_id=$1`, [u.id])).map(f => f.section);
  const posts = follows.length ? await q<PostTeaser>(`SELECT id, slug, title, subtitle, section, published_at, pinned, COALESCE(cover_image, substring(content_html from '<img[^>]*src="([^"]+)"')) AS thumb, left(content_html,1500) head
    FROM posts p WHERE status='published' AND (section = ANY($1) OR extra_sections && $1::text[]) AND NOT EXISTS (SELECT 1 FROM reading_history h WHERE h.user_id=$2 AND h.post_id=p.id) ORDER BY published_at DESC LIMIT 24`, [follows, u.id]) : [];
  return (<><Header /><main id="main" className="wrap">
    <div className="page-head"><div><h1>For you</h1><p>Unread articles from the sections you follow.</p></div></div>
    {!follows.length && <div className="empty">Follow sections to build your feed: {SECTIONS.filter(s => s.slug !== 'announcements').map((s, i) => <span key={s.slug}>{i ? ', ' : ''}<Link href={`/s/${s.slug}`} style={{ color: 'var(--teal)' }}>{s.name}</Link></span>)}.</div>}
    {follows.length > 0 && !posts.length && <div className="empty">You’re all caught up.</div>}
    <div className="grid-3" style={{ paddingBottom: 30 }}>{posts.map(p => <Story key={p.id} p={p} size="m" image="photo" />)}</div>
  </main></>);
}
