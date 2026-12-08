import type { Metadata } from 'next';
import { LocalTime } from '@/components/LocalTime';
import Link from 'next/link';
import { isOwnMedia } from '@/lib/storage';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { Story } from '@/components/Story';
import { FollowButton, Tracker } from '@/components/client';
import { latest, countPublished, lockedSet } from '@/lib/posts';
import { currentUser } from '@/lib/auth';
import { sectionBySlug } from '@/lib/config';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';
const PER = 20;
type P = { params: Promise<{ section: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = sectionBySlug((await params).section);
  return s ? { title: s.name, description: s.blurb } : {};
}

export default async function SectionPage({ params, searchParams }: P) {
  const { section } = await params;
  const s = sectionBySlug(section); if (!s) notFound();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [user, posts, total] = await Promise.all([currentUser(), latest(PER, (page - 1) * PER, s.slug), countPublished(s.slug)]);
  const [locked, following] = await Promise.all([lockedSet(posts, user), user ? one(`SELECT 1 FROM follows WHERE user_id=$1 AND section=$2`, [user.id, s.slug]) : null]);
  const [top, ...rest] = posts;
  return (<>
    <Header active={s.slug} />
    <main id="main" className="wrap">
      <div className="page-head">
        <div><h1>{s.name}</h1><p>{s.blurb}</p></div>
        {s.slug !== 'announcements' && <FollowButton section={s.slug} initial={!!following} signedIn={!!user} />}
      </div>
      {!top && <div className="empty">No articles here yet.</div>}
      {top && page === 1 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr)', gap: 28, paddingBottom: 24, borderBottom: '1px solid var(--rule)' }} className="section-top">
          <Story p={top} size="xl" image="wide" locked={locked.has(top.id)} kicker={false} />
          <div className="stack">{rest.slice(0, 3).map(p => <Story key={p.id} p={p} size="m" kicker={false} locked={locked.has(p.id)} />)}</div>
        </div>
      )}
      {(page === 1 ? rest.slice(3) : posts).map(p => (
        <div className="list-row" key={p.id}>
          <div className="date"><LocalTime iso={p.published_at} /></div>
          <Story p={p} size="m" kicker={false} date={false} locked={locked.has(p.id)} />
          {p.thumb ? <Link className="thumb" href={`/a/${p.slug}`} tabIndex={-1} aria-hidden="true"><img src={isOwnMedia(p.thumb) ? p.thumb.replace(/\.webp$/, '-800.webp') : p.thumb} alt="" loading="lazy" /></Link> : <span />}
        </div>
      ))}
      <nav className="pager" aria-label="Pages">
        {page > 1 ? <Link href={`/s/${s.slug}?page=${page - 1}`}>Newer</Link> : <span />}
        {page * PER < total ? <Link href={`/s/${s.slug}?page=${page + 1}`}>Older</Link> : <span />}
      </nav>
      <Tracker path={`/s/${s.slug}`} />
    </main>
  </>);
}
