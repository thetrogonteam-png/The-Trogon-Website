import type { Metadata } from 'next';
import { LocalTime } from '@/components/LocalTime';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { briefById, briefHtml } from '@/lib/briefs';
import { ShareBar, Tracker } from '@/components/client';
import { SITE } from '@/lib/config';
import { excerpt } from '@/lib/util';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const b = await briefById(Number((await params).id) || 0);
  return b ? { title: b.title, description: excerpt(b.body, 160) } : {};
}
export default async function BriefPage({ params }: P) {
  const b = await briefById(Number((await params).id) || 0); if (!b) notFound();
  return (<>
    <Header />
    <main id="main" className="wrap">
      <article className="article">
        <p className="kicker"><Link href="/briefs">Middle East Briefs</Link></p>
        <h1 className="hed hed-xl">{b.title}</h1>
        <div className="byline"><span><LocalTime iso={b.published_at} /> · <LocalTime iso={b.published_at} f="time" /></span></div>
        <div className="prose" dangerouslySetInnerHTML={{ __html: briefHtml(b.body) }} />
        <ShareBar url={`${SITE.url}/briefs/${b.id}`} title={b.title} />
      </article>
      <Tracker path={`/briefs/${b.id}`} />
    </main>
  </>);
}
