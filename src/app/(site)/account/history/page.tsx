import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { sectionName } from '@/lib/config';
export const dynamic = 'force-dynamic';
export default async function History() {
  const u = await requireUser('/account/history');
  const rows = await q<{ slug: string; title: string; section: string; read_at: string }>(`SELECT p.slug, p.title, p.section, h.read_at FROM reading_history h JOIN posts p ON p.id=h.post_id WHERE h.user_id=$1 AND p.status='published' ORDER BY h.read_at DESC LIMIT 200`, [u.id]);
  return (<><h1>Reading history</h1>
    {!rows.length && <p>Articles you read while signed in will appear here.</p>}
    <ul className="archive-list">{rows.map(r => <li key={r.slug}><span className="d"><LocalTime iso={r.read_at} f="ago" /></span><Link className="hed hed-s" href={`/a/${r.slug}`}>{r.title}</Link><span className="s">{sectionName(r.section)}</span></li>)}</ul></>);
}
