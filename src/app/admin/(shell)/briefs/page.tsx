import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { q, one } from '@/lib/db';
import { saveBrief } from '@/app/admin/actions';
import { DeleteBriefButton } from '@/components/admin/DeleteBriefButton';
import { BriefForm } from '@/components/admin/BriefForm';
import { cleanBrief, briefWhen, briefHref, type DayPart } from '@/lib/briefClean';

export default async function Briefs({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string; e?: string }> }) {
  const sp = await searchParams;
  const editing = sp.edit ? await one<{ id: number; title: string; body: string; published_at: string; day_part: DayPart | null }>(`SELECT id, title, body, published_at, day_part FROM briefs WHERE id=$1`, [Number(sp.edit)]) : null;
  const rows = await q<{ id: number; title: string; body: string; published_at: string; source: string; day_part: DayPart | null }>(`SELECT id, title, left(body, 400) body, published_at, source, day_part FROM briefs ORDER BY published_at DESC, slot_order DESC, id DESC LIMIT 100`);
  return (<>
    <div className="adm-head"><div><h1>Middle East Briefs</h1><p>Briefs appear in the column on the home page and at /briefs. Paste a brief exactly as you post it on WhatsApp; it’s cleaned up for you.</p></div></div>
    {sp.saved && <div className="notice">{sp.saved === 'new' ? 'Brief published.' : 'Brief saved.'}</div>}
    {sp.e && <div className="notice err">A brief needs a title and text.</div>}
    <BriefForm action={saveBrief} today={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })} editing={editing ? (() => { const c = cleanBrief(editing.body); return { id: editing.id, title: editing.title, body: c.body, date: new Date(editing.published_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }), part: editing.day_part ?? c.part ?? (Number(new Date(editing.published_at).toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Jerusalem' })) < 12 ? 'morning' : 'afternoon') }; })() : null} />
    <div className="rows">
      {!rows.length && <div className="empty-state"><h3>No briefs yet</h3><p>Paste your past WhatsApp briefs above to fill the archive.</p></div>}
      {rows.map(b => (
        <div className="row" key={b.id}>
          <div style={{ minWidth: 0 }}><a className="t" href={briefHref(b.id)} target="_blank">{b.title}</a><div className="m"><span>{briefWhen(b.published_at, b.day_part ?? cleanBrief(b.body).part ?? (Number(new Date(b.published_at).toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Jerusalem' })) < 12 ? 'morning' : 'afternoon'))}</span><span>{b.source === 'api' ? 'From script' : 'Added by hand'}</span></div></div>
          <div className="acts"><Link className="abtn" href={`/admin/briefs?edit=${b.id}`}>Edit</Link><DeleteBriefButton id={b.id} /></div>
        </div>))}
    </div>
  </>);
}
