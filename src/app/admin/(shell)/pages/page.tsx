import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { q } from '@/lib/db';
import { createPage } from '@/app/admin/actions';
export default async function Pages() {
  const rows = await q<{ slug: string; title: string; updated_at: string }>(`SELECT slug, title, updated_at FROM pages ORDER BY sort, title`);
  return (<>
    <div className="adm-head"><div><h1>Pages</h1><p>Standing pages linked in the site footer. The legal pages are first drafts: review them before launch.</p></div></div>
    <div className="rows">{rows.map(p => (
      <div className="row" key={p.slug}><div><Link className="t" href={`/admin/pages/${p.slug}`}>{p.title}</Link><div className="m"><span>/p/{p.slug}</span><span><LocalTime iso={p.updated_at} f="ago" prefix="Edited " /></span></div></div>
        <div className="acts"><a className="abtn" href={`/p/${p.slug}`} target="_blank">View</a><Link className="abtn" href={`/admin/pages/${p.slug}`}>Edit</Link></div></div>))}
    </div>
    <form action={createPage} className="panel" style={{ marginTop: 18, display: 'flex', gap: 8 }}><input className="field" name="title" placeholder="New page title, e.g. Contact" required /><button className="abtn primary">Create page</button></form>
  </>);
}
