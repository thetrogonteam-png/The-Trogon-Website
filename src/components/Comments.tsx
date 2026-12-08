import Link from 'next/link';
import { q } from '@/lib/db';
import type { User } from '@/lib/auth';
import { CommentForm, CommentActions } from './client';
import { timeAgo } from '@/lib/util';

type C = { id: number; parent_id: number | null; body: string; created_at: string; user_id: number; name: string | null; email: string; role: string; deleted_at: string | null };
const displayName = (c: C) => c.role === 'admin' ? 'The Trogon' : (c.name || c.email.split('@')[0]);

export async function Comments({ postId, user, next }: { postId: number; user: User | null; next: string }) {
  const rows = await q<C>(`SELECT c.id, c.parent_id, c.body, c.created_at, c.user_id, c.deleted_at, u.name, u.email, u.role
    FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=$1 AND NOT u.banned ORDER BY c.created_at`, [postId]);
  const top = rows.filter(c => !c.parent_id);
  const replies = (id: number) => rows.filter(c => c.parent_id === id && !c.deleted_at);
  const visible = top.filter(c => !c.deleted_at || replies(c.id).length);
  const count = rows.filter(c => !c.deleted_at).length;
  const one = (c: C, isReply = false) => (
    <div className="comment" key={c.id} id={`comment-${c.id}`}>
      {c.deleted_at ? <p style={{ color: 'var(--muted)', fontStyle: 'italic' }}>This comment was deleted.</p> : (<>
        <div className="who">{displayName(c)}{c.role === 'admin' && <span className="badge">Editor</span>}<time dateTime={new Date(c.created_at).toISOString()}>{timeAgo(c.created_at)}</time></div>
        <p>{c.body}</p>
        {user && <CommentActions id={c.id} postId={postId} canReply={!isReply} canDelete={user.id === c.user_id || user.role === 'admin'} />}
      </>)}
      {!isReply && replies(c.id).length > 0 && <div className="replies">{replies(c.id).map(r => one(r, true))}</div>}
    </div>
  );
  return (
    <section className="comments" aria-labelledby="comments-h" id="comments">
      <h2 id="comments-h">{count ? `${count} comment${count === 1 ? '' : 's'}` : 'Comments'}</h2>
      {user ? <CommentForm postId={postId} /> : (
        <p className="sans" style={{ fontSize: 14.5, color: 'var(--muted)' }}><Link href={`/signup?next=${encodeURIComponent(next + '#comments')}`} style={{ color: 'var(--teal)', fontWeight: 600 }}>Subscribe free</Link> or <Link href={`/login?next=${encodeURIComponent(next + '#comments')}`} style={{ color: 'var(--teal)', fontWeight: 600 }}>sign in</Link> to join the conversation.</p>
      )}
      {visible.map(c => one(c))}
    </section>
  );
}
