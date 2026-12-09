import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { briefById, latestBriefs, nearbyBriefs } from '@/lib/briefs';
import { ShareBar, Tracker } from '@/components/client';
import { SITE } from '@/lib/config';
import { excerpt } from '@/lib/util';
import { BriefCard, BriefTimeline } from '@/components/BriefTimeline';
import { currentUser } from '@/lib/auth';
import { AccountTag } from '@/components/AccountTag';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const b = await briefById(Number((await params).id) || 0);
  return b ? { title: b.title, description: excerpt(b.body, 160) } : {};
}
export default async function BriefPage({ params }: P) {
  const b = await briefById(Number((await params).id) || 0); if (!b) notFound();
  const [newest, near, user] = await Promise.all([latestBriefs(1), nearbyBriefs(b, 4), currentUser()]);
  const isLatest = newest[0]?.id === b.id;
  return (<>
    <Header />
    <main id="main" className="wrap lb-page">
      <p className="lb-back"><Link href="/briefs">← All Middle East Briefs</Link>{!user && <AccountTag />}</p>
      <p className="lb-dayline">{b.dayLabel}</p>
      <div className="lb-single"><BriefCard b={b} latest={isLatest} link={false} /></div>
      <ShareBar url={`${SITE.url}/briefs/${b.id}`} title={b.title} />
      {near.length > 0 && <section className="lb-near"><h2 className="lb-near-h">More briefs</h2><BriefTimeline briefs={near} /></section>}
      <Tracker path={`/briefs/${b.id}`} />
    </main>
  </>);
}
