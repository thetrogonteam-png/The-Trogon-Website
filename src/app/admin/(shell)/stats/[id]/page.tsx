import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { postStats, dailyViews, referrers, pct } from '@/lib/adminStats';
import { AreaChart } from '@/components/admin/AreaChart';

export default async function PostStatsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const p = await one<{ id: number; title: string; slug: string; published_at: string }>(`SELECT id, title, slug, published_at FROM posts WHERE id=$1`, [id]);
  if (!p) notFound();
  const [s, views, refs] = await Promise.all([postStats(id), dailyViews(30, id), referrers(3650, id)]);
  return (<>
    <div className="adm-head"><div><p><Link href="/admin/stats">← Stats</Link></p><h1>{p.title}</h1><p>Published <LocalTime iso={p.published_at} /></p></div>
      <div style={{ display: 'flex', gap: 8 }}><Link className="abtn" href={`/admin/posts/${id}`}>Edit</Link><a className="abtn" href={`/a/${p.slug}`} target="_blank">View</a></div></div>
    <div className="tiles">
      <div className="tile"><div className="v">{s!.views.toLocaleString()}</div><div className="l">Views</div></div>
      <div className="tile"><div className="v">{pct(s!.reads, s!.views)}%</div><div className="l">Read to the end</div><div className="d">{s!.reads.toLocaleString()} reads</div></div>
      <div className="tile"><div className="v">{s!.emailed.toLocaleString()}</div><div className="l">Emailed to</div></div>
      <div className="tile"><div className="v">{s!.comments}</div><div className="l">Comments</div><div className="d">{s!.saves} saves</div></div>
    </div>
    <div className="panel"><h2>Views, last 30 days</h2><AreaChart data={views.map(v => ({ day: v.day, v: v.views }))} label="Views per day" unit="views" /></div>
    <div className="panel"><h2>Traffic sources</h2>
      <table className="data"><tbody>{refs.map(r => <tr key={r.referrer}><td>{r.referrer}</td><td className="num">{r.n.toLocaleString()}</td></tr>)}</tbody></table>
      {!refs.length && <p className="help">No views yet.</p>}
    </div>
  </>);
}
