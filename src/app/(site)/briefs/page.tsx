import Link from 'next/link';
import { Header } from '@/components/Header';
import { latestBriefs, countBriefs, briefRank, briefById } from '@/lib/briefs';
import { ScrollToBrief } from '@/components/ScrollToBrief';
import { getSettings } from '@/lib/settings';
import { Tracker } from '@/components/client';
import { BriefTimeline, partName } from '@/components/BriefTimeline';
import { currentUser } from '@/lib/auth';
import { SignupForm } from '@/components/client';
import { AccountTag } from '@/components/AccountTag';
import { Mark } from '@/components/Mark';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Middle East Briefs', description: 'Near-daily summaries of the most important developments in the Middle East.' };
const PER = 15;

export default async function Briefs({ searchParams }: { searchParams: Promise<{ page?: string; b?: string }> }) {
  const sp = await searchParams;
  const user = await currentUser();
  // ?b=<id> opens the page the brief is on and scrolls to it (from search, the home page or the dashboard)
  const want = Number(sp.b) || 0;
  const rank = want ? await briefRank(want) : null;
  const page = user ? (rank != null && !sp.page ? Math.floor(rank / PER) + 1 : Math.max(1, Number(sp.page) || 1)) : 1;
  const [listed, total, s] = await Promise.all([latestBriefs(user ? PER : 1, user ? (page - 1) * PER : 0), countBriefs(), getSettings()]);
  // signed-out readers see the newest brief, plus the one they came for
  const extra = !user && rank != null && !listed.some(b => b.id === want) ? await briefById(want) : null;
  const briefs = extra ? [...listed, extra] : listed;
  const target = rank != null ? want : undefined;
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
      <BriefTimeline briefs={briefs} firstIsLatest={page === 1} target={target} />
      {target && <ScrollToBrief id={target} />}
      {!user && briefs.length > 0 && (
        <div className="wall lb-wall"><div className="wall-box">
          <Mark />
          <h2>Sign up to see every brief</h2>
          <p>The newest brief is open to everyone. Sign up free to scroll back through every Middle East Brief.</p>
          <SignupForm next="/briefs" compact />
          <p className="fine">Already have an account? <Link href="/login?next=/briefs">Sign in</Link>. It’s free.</p>
        </div></div>
      )}
      {user && <nav className="pager">{page > 1 ? <Link href={`/briefs?page=${page - 1}`}>Newer briefs</Link> : <span />}{page * PER < total ? <Link href={`/briefs?page=${page + 1}`}>Older briefs</Link> : <span />}</nav>}
      <Tracker path="/briefs" />
    </main>
  </>);
}
