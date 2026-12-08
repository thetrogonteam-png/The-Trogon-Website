import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { q } from '@/lib/db';
import { sectionName } from '@/lib/config';
import { PostRowActions } from '@/components/admin/PostRowActions';

type Row = { id: number; slug: string; title: string; section: string; status: string; published_at: string | null; scheduled_at: string | null; updated_at: string; pinned: boolean; source: string; views: number; comments: number };
export default async function Posts({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab = ['drafts', 'scheduled'].includes(sp.tab || '') ? sp.tab! : 'published';
  const status = tab === 'drafts' ? 'draft' : tab;
  const term = (sp.q || '').trim();
  const [rows, counts] = await Promise.all([
    q<Row>(`SELECT p.id, p.slug, p.title, p.section, p.status, p.published_at, p.scheduled_at, p.updated_at, p.pinned, p.source,
      (SELECT count(*)::int FROM events e WHERE e.post_id=p.id AND e.kind='view') views,
      (SELECT count(*)::int FROM comments c WHERE c.post_id=p.id AND c.deleted_at IS NULL) comments
      FROM posts p WHERE status=$1 ${term ? `AND (title ILIKE $2 OR subtitle ILIKE $2)` : ''}
      ORDER BY ${status === 'published' ? 'published_at' : status === 'scheduled' ? 'scheduled_at' : 'updated_at'} DESC LIMIT 200`, term ? [status, `%${term}%`] : [status]),
    q<{ status: string; n: number }>(`SELECT status, count(*)::int n FROM posts GROUP BY status`),
  ]);
  const n = (s: string) => counts.find(c => c.status === s)?.n || 0;
  return (<>
    <div className="adm-head"><div><h1>Posts</h1></div><Link className="abtn primary" href="/admin/posts/new" prefetch={false}>New draft</Link></div>
    <nav className="tabs">
      <Link href="/admin/posts" aria-current={tab === 'published' ? 'page' : undefined}>Published<span className="n">{n('published')}</span></Link>
      <Link href="/admin/posts?tab=scheduled" aria-current={tab === 'scheduled' ? 'page' : undefined}>Scheduled<span className="n">{n('scheduled')}</span></Link>
      <Link href="/admin/posts?tab=drafts" aria-current={tab === 'drafts' ? 'page' : undefined}>Drafts<span className="n">{n('draft')}</span></Link>
    </nav>
    <form className="toolbar-row"><input type="hidden" name="tab" value={tab} /><input className="field" name="q" defaultValue={term} placeholder="Search posts" style={{ maxWidth: 320 }} /><button className="abtn">Search</button></form>
    {!rows.length ? <div className="rows"><div className="empty-state"><h3>{tab === 'drafts' ? 'No drafts' : tab === 'scheduled' ? 'Nothing scheduled' : 'Nothing published yet'}</h3><p>Start a new draft, or bring in your Substack archive from <Link href="/admin/import" style={{ color: 'var(--teal)' }}>Import</Link>.</p></div></div> : (
      <div className="rows">{rows.map(r => (
        <div className="row" key={r.id}>
          <div style={{ minWidth: 0 }}>
            <Link className="t" href={`/admin/posts/${r.id}`}>{r.title || 'Untitled'}</Link>
            <div className="m">
              {r.pinned && <span className="pill lead">Lead story</span>}
              {r.status === 'scheduled' && <span className="pill sch">Scheduled <LocalTime iso={r.scheduled_at} f="datetime" /></span>}
              <span>{sectionName(r.section)}</span>
              <span>{r.status === 'published' ? <LocalTime iso={r.published_at} /> : <LocalTime iso={r.updated_at} f="ago" prefix="Edited " />}</span>
              {r.status === 'published' && <><span>{r.views.toLocaleString()} views</span><span>{r.comments} comments</span></>}
              {r.source === 'substack' && <span>Imported from Substack</span>}
            </div>
          </div>
          <PostRowActions id={r.id} slug={r.slug} status={r.status} pinned={r.pinned} />
        </div>))}
      </div>)}
  </>);
}
