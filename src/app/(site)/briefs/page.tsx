import Link from 'next/link';
import { Header } from '@/components/Header';
import { latestBriefs, countBriefs } from '@/lib/briefs';
import { getSettings } from '@/lib/settings';
import { Tracker } from '@/components/client';
import { BriefTimeline, partName } from '@/components/BriefTimeline';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Middle East Briefs', description: 'Near-daily summaries of the most important developments in the Middle East.' };
const PER = 15;

export default async function Briefs({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [briefs, total, s] = await Promise.all([latestBriefs(PER, (page - 1) * PER), countBriefs(), getSettings()]);
  const top = briefs[0];
  return (<>
    <Header />
    <main id="main" className="wrap lb-page">
      <header className="lb-hero">
        <p className="lb-live"><span className="lb-pulse" aria-hidden="true" />Daily updates</p>
        <h1>{s.briefsTitle}</h1>
        <p className="lb-sub">The day’s key developments across the Middle East, every morning and afternoon. Free for everyone.</p>
        <div className="lb-hero-row">
          {top && page === 1 && <span className="lb-updated">Last update: <strong>{top.dayLabel.replace(/, \d{4}$/, '')} · {partName(top)}</strong></span>}
          {s.whatsappUrl && <a className="btn lb-wa" href={s.whatsappUrl} target="_blank" rel="noopener noreferrer">Follow on WhatsApp</a>}
        </div>
      </header>
      {!briefs.length && <div className="empty">No briefs yet.</div>}
      <BriefTimeline briefs={briefs} firstIsLatest={page === 1} />
      <nav className="pager">{page > 1 ? <Link href={`/briefs?page=${page - 1}`}>Newer briefs</Link> : <span />}{page * PER < total ? <Link href={`/briefs?page=${page + 1}`}>Older briefs</Link> : <span />}</nav>
      <Tracker path="/briefs" />
    </main>
  </>);
}
