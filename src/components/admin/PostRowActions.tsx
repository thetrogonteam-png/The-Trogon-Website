'use client';
import Link from 'next/link';
import { useEffect, useRef, useTransition } from 'react';
import { togglePin, deletePost, unpublishPost, duplicatePost } from '@/app/admin/actions';

export function PostRowActions({ id, slug, status, pinned }: { id: number; slug: string; status: string; pinned: boolean }) {
  const [pending, start] = useTransition();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { // close the ⋯ menu when clicking anywhere else
    const close = (e: PointerEvent) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    document.addEventListener('pointerdown', close); return () => document.removeEventListener('pointerdown', close);
  }, []);
  return (
    <div className="acts">
      {status === 'published' && <a className="abtn" href={`/admin/posts/${id}/whatsapp-image`} download title="A square picture of the article's opening, ready to post on WhatsApp">WhatsApp image</a>}
      {status === 'published' && <button className="abtn" disabled={pending} onClick={() => start(() => togglePin(id))} title="Make this the home page lead story">{pinned ? 'Unpin lead' : 'Pin to lead'}</button>}
      <Link className="abtn" href={`/admin/posts/${id}`}>Edit</Link>
      <details ref={menu} style={{ position: 'relative' }}>
        <summary className="abtn" style={{ listStyle: 'none' }} aria-label="More actions">⋯</summary>
        <div style={{ position: 'absolute', right: 0, top: 'calc(100% + 4px)', background: 'var(--paper)', border: '1px solid var(--a-line)', borderRadius: 8, padding: 6, zIndex: 5, minWidth: 170, display: 'grid', gap: 2, boxShadow: '0 8px 24px rgba(0,0,0,.08)' }}>
          <a className="abtn ghost" href={`/a/${slug}`} target="_blank" rel="noreferrer">{status === 'published' ? 'View on site' : 'Preview'}</a>
          {status === 'published' && <Link className="abtn ghost" href={`/admin/stats/${id}`}>Stats</Link>}
          <button className="abtn ghost" disabled={pending} onClick={() => start(() => duplicatePost(id))}>Duplicate</button>
          {status === 'published' && <button className="abtn ghost" disabled={pending} onClick={() => confirm('Unpublish this article? It goes back to drafts and disappears from the site.') && start(() => unpublishPost(id))}>Unpublish</button>}
          <button className="abtn ghost danger" disabled={pending} onClick={() => (status === 'draft' || confirm('Delete this article permanently? Its stats are deleted too.')) && start(() => deletePost(id))}>Delete</button>
        </div>
      </details>
    </div>
  );
}
