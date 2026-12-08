import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { sectionName } from '@/lib/config';
export const dynamic = 'force-dynamic';
export default async function Saved() {
  const u = await requireUser('/account/saved');
  const rows = await q<{ slug: string; title: string; section: string; created_at: string }>(`SELECT p.slug, p.title, p.section, s.created_at FROM saves s JOIN posts p ON p.id=s.post_id WHERE s.user_id=$1 AND p.status='published' ORDER BY s.created_at DESC`, [u.id]);
  return (<><h1>Saved articles</h1>
    {!rows.length && <p>Nothing saved yet. Press <strong>Save</strong> on any article to keep it here.</p>}
    <ul className="archive-list">{rows.map(r => <li key={r.slug}><span className="d"><LocalTime iso={r.created_at} f="short" /></span><Link className="hed hed-s" href={`/a/${r.slug}`}>{r.title}</Link><span className="s">{sectionName(r.section)}</span></li>)}</ul></>);
}
