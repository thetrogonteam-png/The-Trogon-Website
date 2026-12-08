import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { q, one } from '@/lib/db';
import { saveBrief } from '@/app/admin/actions';
import { DeleteBriefButton } from '@/components/admin/DeleteBriefButton';
import { DateTimeField } from '@/components/admin/DateTimeField';

export default async function Briefs({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string; e?: string }> }) {
  const sp = await searchParams;
  const editing = sp.edit ? await one<{ id: number; title: string; body: string; published_at: string }>(`SELECT id, title, body, published_at FROM briefs WHERE id=$1`, [Number(sp.edit)]) : null;
  const rows = await q<{ id: number; title: string; body: string; published_at: string; source: string }>(`SELECT id, title, left(body, 180) body, published_at, source FROM briefs ORDER BY published_at DESC LIMIT 100`);
  return (<>
    <div className="adm-head"><div><h1>Middle East Briefs</h1><p>Briefs appear in the column on the home page and at /briefs. Your brief script can post them automatically (see Settings).</p></div></div>
    {sp.saved && <div className="notice">Brief saved.</div>}
    {sp.e && <div className="notice err">A brief needs a title and text.</div>}
    <form action={saveBrief} className="panel">
      <h2>{editing ? 'Edit brief' : 'Add a brief'}</h2>
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 220px', gap: 12 }}>
        <div className="form-row"><label className="lbl" htmlFor="bt">Title</label><input id="bt" className="field" name="title" defaultValue={editing?.title} placeholder="Evening Brief: Ceasefire talks resume" required /></div>
        <div className="form-row"><label className="lbl" htmlFor="bd">Date & time</label><DateTimeField id="bd" name="published_at" iso={editing ? new Date(editing.published_at).toISOString() : null} /><p className="help">Leave empty for now.</p></div>
      </div>
      <div className="form-row"><label className="lbl" htmlFor="bb">Text</label><textarea id="bb" className="field" name="body" rows={12} defaultValue={editing?.body} required placeholder="Paste the brief exactly as you post it on WhatsApp. *Bold*, _italic_ and • bullets are formatted automatically." /></div>
      <div style={{ display: 'flex', gap: 8 }}><button className="abtn primary">{editing ? 'Save changes' : 'Publish brief'}</button>{editing && <Link className="abtn" href="/admin/briefs">Cancel</Link>}</div>
    </form>
    <div className="rows">
      {!rows.length && <div className="empty-state"><h3>No briefs yet</h3><p>Paste your past WhatsApp briefs above to fill the archive.</p></div>}
      {rows.map(b => (
        <div className="row" key={b.id}>
          <div style={{ minWidth: 0 }}><a className="t" href={`/briefs/${b.id}`} target="_blank">{b.title}</a><div className="m"><span><LocalTime iso={b.published_at} f="datetime" /></span><span>{b.source === 'api' ? 'From script' : 'Added by hand'}</span></div></div>
          <div className="acts"><Link className="abtn" href={`/admin/briefs?edit=${b.id}`}>Edit</Link><DeleteBriefButton id={b.id} /></div>
        </div>))}
    </div>
  </>);
}
