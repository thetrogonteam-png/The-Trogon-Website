import Link from 'next/link';
import { one } from '@/lib/db';
import { AdminNav } from '@/components/admin/AdminNav';
import { signOut } from '@/app/actions';

export default async function Shell({ children }: { children: React.ReactNode }) {
  const c = await one<{ drafts: number; subs: number; comments: number }>(`SELECT
    (SELECT count(*)::int FROM posts WHERE status<>'published') drafts,
    (SELECT count(*)::int FROM users WHERE role IN ('reader','admin')) subs,
    (SELECT count(*)::int FROM comments WHERE deleted_at IS NULL AND created_at > now() - interval '7 days') comments`);
  return (
    <div className="adm">
      <aside className="adm-side">
        <Link href="/admin" className="brand"><img src="/brand/mark.png" alt="" /><span>The Trogon</span></Link>
        <Link href="/admin/posts/new" className="abtn primary new" prefetch={false}>New draft</Link>
        <AdminNav counts={c || { drafts: 0, subs: 0, comments: 0 }} />
        <div className="foot">
          <Link href="/" target="_blank">View site</Link>
          <form action={signOut}><button className="abtn ghost" style={{ padding: 0, color: 'inherit', fontWeight: 400 }}>Sign out</button></form>
        </div>
      </aside>
      <main className="adm-main" id="main">{children}</main>
    </div>
  );
}
