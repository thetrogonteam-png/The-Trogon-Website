import Link from 'next/link';
import { Header } from '@/components/Header';
import { latestBriefs, countBriefs } from '@/lib/briefs';
import { getSettings } from '@/lib/settings';
import { Tracker } from '@/components/client';
import { BriefTimeline, partName } from '@/components/BriefTimeline';
import { currentUser } from '@/lib/auth';
import { SignupForm } from '@/components/client';
import { AccountTag } from '@/components/AccountTag';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Middle East Briefs', description: 'Near-daily summaries of the most important developments in the Middle East.' };
const PER = 15;

export default async function Briefs({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const pageAsked = Math.max(1, Number((await searchParams).page) || 1);
  const user = await currentUser();
  const page = user ? pageAsked : 1;
  const [briefs, total, s] = await Promise.all([latestBriefs(user ? PER : 1, user ? (page - 1) * PER : 0), countBriefs(), getSettings()]);
  const top = briefs[0];
  return (<>
    <Header />
    <main id="main" className="wrap lb-page">
      <header className="lb-hero">
        <p className="lb-live"><span className="lb-pulse" aria-hidden="true" />Daily updates</p>
        <h1>{s.briefsTitle}</h1>
        {!user && <p style={{ margin: '0 0 10px' }}><AccountTag /></p>}
        <p className="lb-sub">The day’s key developments across the Middle East, every morning and afternoon. Free with an account.</p>
        <div className="lb-hero-row">
          {top && page === 1 && <span className="lb-updated">Last update: <strong>{top.dayLabel.replace(/, \d{4}$/, '')} · {partName(top)}</strong></span>}
          {s.whatsappUrl && <a className="btn lb-wa" href={s.whatsappUrl} target="_blank" rel="noopener noreferrer">Follow on WhatsApp</a>}
        </div>
      </header>
      {!briefs.length && <div className="empty">No briefs yet.</div>}
      <BriefTimeline briefs={briefs} firstIsLatest={page === 1} />
      {!user && briefs.length > 0 && (
        <div className="wall lb-wall"><div className="wall-box">
          <img src="/brand/mark.png" alt="" />
          <h2>Sign up to see every brief</h2>
          <p>The newest brief is open to everyone. Sign up free to scroll back through every Middle East Brief{total > 1 ? ` (${total.toLocaleString()} so far)` : ''}.</p>
          <SignupForm next="/briefs" compact />
          <p className="fine">Already have an account? <Link href="/login?next=/briefs">Sign in</Link>. Free, no card needed.</p>
        </div></div>
      )}
      {user && <nav className="pager">{page > 1 ? <Link href={`/briefs?page=${page - 1}`}>Newer briefs</Link> : <span />}{page * PER < total ? <Link href={`/briefs?page=${page + 1}`}>Older briefs</Link> : <span />}</nav>}
      <Tracker path="/briefs" />
    </main>
  </>);
}
