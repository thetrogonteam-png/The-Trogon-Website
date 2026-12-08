import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { q } from '@/lib/db';
import { CommentModActions } from '@/components/admin/CommentModActions';
type C = { id: number; body: string; created_at: string; deleted_at: string | null; user_id: number; email: string; name: string | null; banned: boolean; title: string; slug: string };
export default async function Comments({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const all = (await searchParams).show === 'deleted';
  const rows = await q<C>(`SELECT c.id, c.body, c.created_at, c.deleted_at, u.id user_id, u.email, u.name, u.banned, p.title, p.slug
    FROM comments c JOIN users u ON u.id=c.user_id JOIN posts p ON p.id=c.post_id WHERE ${all ? 'c.deleted_at IS NOT NULL' : 'c.deleted_at IS NULL'} AND u.role<>'admin'
    ORDER BY c.created_at DESC LIMIT 200`);
  return (<>
    <div className="adm-head"><div><h1>Comments</h1><p>Comments appear immediately. Readers need a confirmed account to comment. Remove anything that breaks the rules, and ban repeat offenders.</p></div></div>
    <nav className="tabs"><Link href="/admin/comments" aria-current={!all ? 'page' : undefined}>Recent</Link><Link href="/admin/comments?show=deleted" aria-current={all ? 'page' : undefined}>Deleted</Link></nav>
    <div className="rows">
      {!rows.length && <div className="empty-state"><h3>No comments{all ? ' deleted' : ' yet'}</h3></div>}
      {rows.map(c => (
        <div className="row" key={c.id} style={{ alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <div className="m" style={{ marginTop: 0 }}><strong style={{ color: 'var(--ink)' }}>{c.name || c.email}</strong><span>{c.email}</span><span><LocalTime iso={c.created_at} f="ago" /></span><span>on <a href={`/a/${c.slug}#comment-${c.id}`} target="_blank" style={{ color: 'var(--teal)' }}>{c.title}</a></span>{c.banned && <span className="pill">Banned</span>}</div>
            <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.body}</p>
          </div>
          {!all && <CommentModActions id={c.id} userId={c.user_id} banned={c.banned} />}
        </div>))}
    </div>
  </>);
}
