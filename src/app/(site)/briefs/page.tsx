import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { Header } from '@/components/Header';
import { latestBriefs, countBriefs, briefHtml } from '@/lib/briefs';
import { getSettings } from '@/lib/settings';
import { Tracker } from '@/components/client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Middle East Briefs', description: 'Near-daily summaries of the most important developments in the Middle East.' };
const PER = 15;

export default async function Briefs({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [briefs, total, s] = await Promise.all([latestBriefs(PER, (page - 1) * PER), countBriefs(), getSettings()]);
  return (<>
    <Header />
    <main id="main" className="wrap" style={{ maxWidth: 780 }}>
      <div className="page-head">
        <div><h1>{s.briefsTitle}</h1><p>Short, near-daily summaries of what’s happening across the region. Free for everyone.</p></div>
        {s.whatsappUrl && <a className="btn" href={s.whatsappUrl} target="_blank" rel="noopener noreferrer">Follow on WhatsApp</a>}
      </div>
      {!briefs.length && <div className="empty">No briefs yet.</div>}
      {briefs.map(b => (
        <article key={b.id} style={{ padding: '6px 0 22px', borderBottom: '1px solid var(--rule)', marginBottom: 20 }}>
          <p className="kicker"><LocalTime iso={b.published_at} /> · <LocalTime iso={b.published_at} f="time" /></p>
          <h2 className="hed hed-l" style={{ marginBottom: 10 }}><Link href={`/briefs/${b.id}`}>{b.title}</Link></h2>
          <div className="prose brief-body" style={{ fontSize: 17 }} dangerouslySetInnerHTML={{ __html: briefHtml(b.body) }} />
        </article>
      ))}
      <nav className="pager">{page > 1 ? <Link href={`/briefs?page=${page - 1}`}>Newer</Link> : <span />}{page * PER < total ? <Link href={`/briefs?page=${page + 1}`}>Older</Link> : <span />}</nav>
      <Tracker path="/briefs" />
    </main>
  </>);
}
