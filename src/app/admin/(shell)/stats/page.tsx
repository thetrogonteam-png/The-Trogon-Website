import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { overview, dailyViews, dailySubs, topPosts, referrers, delta, pct } from '@/lib/adminStats';
import { AreaChart } from '@/components/admin/AreaChart';
import { q } from '@/lib/db';

export default async function Stats({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const days = [7, 30, 90, 365].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const [o, views, subs, top, refs, emails] = await Promise.all([overview(days), dailyViews(days), dailySubs(days), topPosts(days, 15), referrers(days),
    q<{ subject: string; sent: number; failed: number; started_at: string }>(`SELECT subject, sent, failed, started_at FROM email_sends ORDER BY started_at DESC LIMIT 8`)]);
  const refMax = Math.max(1, ...refs.map(r => r.n));
  return (<>
    <div className="adm-head"><div><h1>Stats</h1><p>Privacy-friendly: no cookies, no IP addresses stored.</p></div>
      <nav className="tabs" style={{ margin: 0, border: 0 }}>{[7, 30, 90, 365].map(d => <Link key={d} href={`/admin/stats?days=${d}`} aria-current={d === days ? 'page' : undefined}>{d === 365 ? '1 year' : `${d} days`}</Link>)}</nav></div>
    <div className="tiles">
      <div className="tile"><div className="v">{o!.views.toLocaleString()}</div><div className="l">Page views</div><div className="d">{delta(o!.views, o!.prev_views)}</div></div>
      <div className="tile"><div className="v">{o!.visitors.toLocaleString()}</div><div className="l">Unique visitors</div></div>
      <div className="tile"><div className="v">{o!.new_subs.toLocaleString()}</div><div className="l">New accounts</div><div className="d">{delta(o!.new_subs, o!.prev_new_subs)}</div></div>
      <div className="tile"><div className="v">{o!.subs.toLocaleString()}</div><div className="l">Total accounts</div></div>
    </div>
    <div className="panel"><h2>Page views per day</h2><AreaChart data={views.map(v => ({ day: v.day, v: v.views }))} label="Page views per day" unit="views" /></div>
    <div className="panel"><h2>Total accounts</h2><AreaChart data={subs.map(v => ({ day: v.day, v: v.total, v2: v.everyone }))} label="Total accounts per day" unit="accounts" first="Accounts" second="Accounts + email-only" /></div>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)', gap: 18 }}>
      <div className="panel"><h2>Articles</h2>
        <table className="data"><thead><tr><th>Article</th><th className="num">Views</th><th className="num">Read to end</th></tr></thead>
          <tbody>{top.map(p => <tr key={p.id}><td><Link href={`/admin/stats/${p.id}`}>{p.title}</Link></td><td className="num">{p.views.toLocaleString()}</td><td className="num">{pct(p.reads, p.views)}%</td></tr>)}</tbody></table>
        {!top.length && <p className="help">No article views in this period.</p>}
      </div>
      <div className="panel"><h2>Where visitors come from</h2>
        <p className="help" style={{ marginTop: -4 }}>People visiting any page (the home page, briefs, games and articles), counted once a day each. The Articles table only counts article pages. “Direct / email” means they didn’t follow a link from another website: they typed the address, used a bookmark, or tapped a link in an email or an app like WhatsApp.</p>
        {refs.map(r => <div key={r.referrer} style={{ marginBottom: 10 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><span>{r.referrer}</span><span>{r.n.toLocaleString()}</span></div><div className="meter"><i style={{ width: `${(r.n / refMax) * 100}%` }} /></div></div>)}
        {!refs.length && <p className="help">No data yet.</p>}
      </div>
    </div>
    <div className="panel"><h2>Recent email sends</h2>
      <table className="data"><thead><tr><th>Subject</th><th className="num">Delivered</th><th className="num">Failed</th><th>Sent</th></tr></thead>
        <tbody>{emails.map(e => <tr key={e.started_at}><td>{e.subject}</td><td className="num">{e.sent.toLocaleString()}</td><td className="num">{e.failed}</td><td><LocalTime iso={e.started_at} f="datetime" /></td></tr>)}</tbody></table>
      {!emails.length && <p className="help">No newsletters sent yet.</p>}
    </div>
  </>);
}
