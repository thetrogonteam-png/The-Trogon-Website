import Link from 'next/link';
import { briefHtml, type Brief } from '@/lib/briefs';
import { briefHref } from '@/lib/briefClean';

/** Live-report look for Middle East Briefs: a timeline grouped by day, one card per brief,
    each news item its own row. Shared by /briefs, a single brief and the home column. */
const Sun = ({ part }: { part: string | null }) => part === 'afternoon'
  ? <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="15" r="5" fill="currentColor" /><path d="M2 20h20M12 4v3M4.9 7.9l2.1 2.1M19.1 7.9 17 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" /></svg>
  : <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
export const partName = (b: Brief) => (b.day_part === 'afternoon' ? 'Afternoon' : 'Morning');
const count = (b: Brief) => (b.body.match(/^•/gm) || []).length;

export function BriefCard({ b, latest = false, limit, target = false }: { b: Brief; latest?: boolean; limit?: number; target?: boolean }) {
  let html = briefHtml(b.body);
  let more = 0;
  if (limit) { const items = html.match(/<li>[\s\S]*?<\/li>/g) || []; if (items.length > limit) { more = items.length - limit; html = html.replace(/<ul>[\s\S]*<\/ul>/, `<ul>${items.slice(0, limit).join('')}</ul>`); } }
  const n = count(b);
  return (
    <article id={`brief-${b.id}`} className={`lb-card ${latest ? 'is-latest' : ''} ${target ? 'is-target' : ''}`}>
      <header className="lb-card-head">
        <span className={`lb-part ${b.day_part === 'afternoon' ? 'pm' : 'am'}`}><Sun part={b.day_part} />{partName(b)}</span>
        {latest && <span className="lb-part lb-latest"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor" /><circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" fill="none" opacity=".45" /></svg>Latest</span>}
        {n > 0 && <span className="lb-count">{n} update{n === 1 ? '' : 's'}</span>}
      </header>
      <h3 className="lb-title">{b.title}</h3>
      <div className="lb-items" dangerouslySetInnerHTML={{ __html: html }} />
      {more > 0 && <Link className="lb-more" href={briefHref(b.id)}>+ {more} more update{more === 1 ? '' : 's'}</Link>}
    </article>
  );
}

export function BriefTimeline({ briefs, firstIsLatest = false, target }: { briefs: Brief[]; firstIsLatest?: boolean; target?: number }) {
  const days: { day: string; label: string; items: Brief[] }[] = [];
  for (const b of briefs) { const last = days[days.length - 1]; if (last && last.day === b.day) last.items.push(b); else days.push({ day: b.day, label: b.dayLabel, items: [b] }); }
  return (
    <div className="lb-timeline">
      {days.map((d, di) => (
        <section key={d.day} className="lb-day" aria-label={d.label}>
          <h2 className="lb-day-head"><span>{d.label}</span></h2>
          {d.items.map((b, i) => (
            <div key={b.id} className="lb-entry">
              <span className={`lb-dot ${firstIsLatest && di === 0 && i === 0 ? 'live' : ''}`} aria-hidden="true" />
              <BriefCard b={b} latest={firstIsLatest && di === 0 && i === 0} target={b.id === target} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
