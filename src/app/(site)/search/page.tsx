import Link from 'next/link';
import { Header } from '@/components/Header';
import { search, lockedSet } from '@/lib/posts';
import { currentUser } from '@/lib/auth';
import { SECTIONS, sectionName } from '@/lib/config';
import { fmtDate, esc } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Search' };
type P = { searchParams: Promise<{ q?: string; section?: string; since?: string; sort?: string; page?: string }> };

export default async function SearchPage({ searchParams }: P) {
  const sp = await searchParams;
  const term = (sp.q || '').slice(0, 200);
  const page = Math.max(1, Number(sp.page) || 1);
  const active = !!(term || sp.section || sp.since);
  const [user, res] = await Promise.all([currentUser(), active ? search({ q: term, section: sp.section || undefined, since: sp.since, sort: sp.sort === 'newest' ? 'newest' : 'relevance', limit: 20, offset: (page - 1) * 20 }) : Promise.resolve({ rows: [], total: 0 })]);
  const locked = await lockedSet(res.rows, user);
  const qs = (patch: Record<string, string | number>) => '?' + new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as any, ...patch }).toString();
  // Only <mark> survives from the snippet; everything else is escaped.
  const safeSnippet = (s: string) => esc(s).replace(/&lt;mark&gt;/g, '<mark>').replace(/&lt;\/mark&gt;/g, '</mark>');
  return (<>
    <Header />
    <main id="main" className="wrap" style={{ maxWidth: 900 }}>
      <div className="page-head"><div><h1>Search</h1></div></div>
      <form className="search-bar" role="search">
        <label className="sr-only" htmlFor="q">Search terms</label>
        <input id="q" className="field" name="q" defaultValue={term} placeholder="Search The Trogon" autoFocus={!active} />
        <select name="section" defaultValue={sp.section || ''} aria-label="Section"><option value="">All sections</option>{SECTIONS.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select>
        <select name="since" defaultValue={sp.since || ''} aria-label="Date"><option value="">Any time</option><option value="week">Past week</option><option value="month">Past month</option><option value="year">Past year</option></select>
        <select name="sort" defaultValue={sp.sort || 'relevance'} aria-label="Sort"><option value="relevance">Most relevant</option><option value="newest">Newest</option></select>
        <button className="btn">Search</button>
      </form>
      {active && <p className="sans" style={{ color: 'var(--muted)', fontSize: 14 }}>{res.total} result{res.total === 1 ? '' : 's'}{term && <> for “{term}”</>}</p>}
      {res.rows.map(p => (
        <div className="list-row" key={p.id} style={{ gridTemplateColumns: '120px minmax(0,1fr)' }}>
          <div className="date">{fmtDate(p.published_at)}<br />{sectionName(p.section)}</div>
          <div>
            <h3 className="hed hed-m"><Link href={`/a/${p.slug}`}>{p.title}</Link>{locked.has(p.id) && <span className="lock" style={{ marginLeft: 8, verticalAlign: 'middle' }}>Subscribers</span>}</h3>
            {p.snippet ? <p className="snippet" dangerouslySetInnerHTML={{ __html: '…' + safeSnippet(p.snippet) + '…' }} /> : p.subtitle && <p className="snippet">{p.subtitle}</p>}
          </div>
        </div>
      ))}
      {active && !res.total && <div className="empty">Nothing matched. Try fewer words or a different section.</div>}
      {res.total > page * 20 && <nav className="pager"><span />{<Link href={qs({ page: page + 1 })}>More results</Link>}</nav>}
    </main>
  </>);
}
