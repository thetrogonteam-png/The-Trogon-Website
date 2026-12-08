import Link from 'next/link';
import { Header } from '@/components/Header';
import { archiveIndex } from '@/lib/posts';
import { sectionName } from '@/lib/config';
import { Tracker } from '@/components/client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Archive', description: 'Every article published by The Trogon.' };
const TZ = 'Asia/Jerusalem';

export default async function Archive() {
  const posts = await archiveIndex();
  const groups = new Map<string, Map<string, typeof posts>>();
  for (const p of posts) {
    const d = new Date(p.published_at);
    const y = d.toLocaleString('en-US', { year: 'numeric', timeZone: TZ });
    const m = d.toLocaleString('en-US', { month: 'long', timeZone: TZ });
    if (!groups.has(y)) groups.set(y, new Map());
    const ym = groups.get(y)!; if (!ym.has(m)) ym.set(m, []); ym.get(m)!.push(p);
  }
  return (<>
    <Header active="archive" />
    <main id="main" className="wrap" style={{ maxWidth: 900 }}>
      <div className="page-head"><div><h1>Archive</h1><p>Every article we’ve published, newest first. {posts.length} in total.</p></div><Link className="btn ghost small" href="/search">Search the archive</Link></div>
      {[...groups].map(([y, months]) => (
        <section key={y}>
          <h2 className="archive-year">{y}</h2>
          {[...months].map(([m, items]) => (
            <div key={m}>
              <h3 className="archive-month">{m}</h3>
              <ul className="archive-list">{items.map(p => (
                <li key={p.id}>
                  <span className="d">{new Date(p.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ })}</span>
                  <Link className="hed hed-s" href={`/a/${p.slug}`}>{p.title}</Link>
                  <span className="s">{sectionName(p.section)}</span>
                </li>))}
              </ul>
            </div>
          ))}
        </section>
      ))}
      <Tracker path="/archive" />
    </main>
  </>);
}
