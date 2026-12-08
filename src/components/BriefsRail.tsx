import Link from 'next/link';
import { latestBriefs, briefHtml } from '@/lib/briefs';
import { getSettings } from '@/lib/settings';
import { fmtShort, fmtTime, timeAgo } from '@/lib/util';

export async function BriefsRail() {
  const [briefs, s] = await Promise.all([latestBriefs(7), getSettings()]);
  const [first, ...rest] = briefs;
  return (
    <aside className="rail" aria-labelledby="briefs-h">
      <div className="briefs-head">
        <h2 id="briefs-h"><span className="live-dot" aria-hidden="true" />{s.briefsTitle}</h2>
        <Link className="sans" style={{ fontSize: 13, color: 'var(--teal)', fontWeight: 600 }} href="/briefs">All briefs</Link>
      </div>
      {!first && <p className="fine">Briefs will appear here as they're published.</p>}
      {first && (
        <div className="brief-latest">
          <time dateTime={new Date(first.published_at).toISOString()}>{timeAgo(first.published_at)} · {fmtTime(first.published_at)}</time>
          <h3><Link href={`/briefs/${first.id}`}>{first.title}</Link></h3>
          <div className={`brief-body ${first.body.length > 900 ? 'clip' : ''}`} dangerouslySetInnerHTML={{ __html: briefHtml(first.body) }} />
          {first.body.length > 900 && <p className="sans" style={{ fontSize: 13, margin: '0 0 10px' }}><Link href={`/briefs/${first.id}`} style={{ color: 'var(--teal)', fontWeight: 600 }}>Read the full brief</Link></p>}
        </div>
      )}
      {rest.map(b => (
        <Link key={b.id} href={`/briefs/${b.id}`} className="brief-item">
          <time dateTime={new Date(b.published_at).toISOString()}>{fmtShort(b.published_at)}, {fmtTime(b.published_at)}</time>
          <span>{b.title}</span>
        </Link>
      ))}
      {s.whatsappUrl && (
        <a className="wa-link" href={s.whatsappUrl} target="_blank" rel="noopener noreferrer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3z" /></svg>
          Get the briefs on WhatsApp
        </a>
      )}
    </aside>
  );
}
