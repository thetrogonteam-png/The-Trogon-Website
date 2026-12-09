import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { q } from '@/lib/db';
import { overview, dailyViews, dailySubs, topPosts, delta, pct } from '@/lib/adminStats';
import { AreaChart } from '@/components/admin/AreaChart';
import { emailConfigured } from '@/lib/email';
import { pushConfigured } from '@/lib/push';
import { briefApiKey } from '@/lib/settings';
import { storageReady } from '@/lib/storage';

export default async function AdminHome() {
  const [o, series, subsSeries, top, drafts, recentSubs, briefKey] = await Promise.all([
    overview(30), dailyViews(30), dailySubs(30), topPosts(30, 5),
    q<{ id: number; title: string; status: string; updated_at: string; scheduled_at: string | null }>(`SELECT id, title, status, updated_at, scheduled_at FROM posts WHERE status<>'published' ORDER BY updated_at DESC LIMIT 5`),
    q<{ email: string; created_at: string }>(`SELECT email, created_at FROM users WHERE role IN ('reader','admin') ORDER BY created_at DESC LIMIT 6`),
    briefApiKey(),
  ]);
  const setup = [
    !emailConfigured() && 'Email sending isn’t connected yet (RESEND_API_KEY). Newsletters, welcome and password-reset emails are only written to the server log.',
    !pushConfigured() && 'Push notifications aren’t set up yet (VAPID keys).',
    !briefKey && 'Your brief script can’t post to the site yet. Create a key in Settings.',
    !storageReady() && 'Image storage isn’t connected (Cloudflare R2 settings). Image and PDF uploads won’t work until it is.',
    process.env.VERCEL && !process.env.CRON_SECRET && 'Scheduled posts need CRON_SECRET (in Vercel and in your GitHub repo secrets) to publish on time.',
  ].filter(Boolean) as string[];
  return (<>
    <div className="adm-head"><div><h1>Home</h1><p>Last 30 days</p></div><Link className="abtn primary" href="/admin/posts/new" prefetch={false}>New draft</Link></div>
    {setup.length > 0 && <div className="panel" style={{ borderColor: '#f0dca8' }}><h2>Finish setting up</h2><ul style={{ margin: 0, paddingLeft: 18, color: 'var(--a-muted)' }}>{setup.map(s => <li key={s}>{s}</li>)}</ul><p className="help">See the README for step-by-step setup. <Link href="/admin/settings" style={{ color: 'var(--teal)' }}>Settings</Link></p></div>}
    <div className="tiles">
      <div className="tile"><div className="v">{o!.subs.toLocaleString()}</div><div className="l">Subscribers</div><div className="d">+{o!.new_subs} in 30 days</div></div>
      <div className="tile"><div className="v">{o!.views.toLocaleString()}</div><div className="l">Page views</div><div className="d">{delta(o!.views, o!.prev_views)}</div></div>
      <div className="tile"><div className="v">{o!.visitors.toLocaleString()}</div><div className="l">Unique visitors</div></div>
      <div className="tile"><div className="v">{o!.reads.toLocaleString()}</div><div className="l">Articles read to the end</div></div>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18 }}>
      <div className="panel"><h2>Views per day <Link href="/admin/stats">All stats</Link></h2><AreaChart data={series.map(s => ({ day: s.day, v: s.views }))} label="Page views per day" unit="views" /></div>
      <div className="panel"><h2>Subscribers <Link href="/admin/subscribers">All</Link></h2><AreaChart data={subsSeries.map(s => ({ day: s.day, v: s.total }))} label="Total subscribers" unit="subscribers" /></div>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)', gap: 18 }}>
      <div className="panel"><h2>Top articles <Link href="/admin/stats">More</Link></h2>
        {!top.length && <p className="help">Views will appear once readers arrive.</p>}
        <table className="data"><tbody>{top.map(p => <tr key={p.id}><td><Link href={`/admin/stats/${p.id}`}>{p.title}</Link></td><td className="num">{p.views.toLocaleString()} views</td><td className="num">{pct(p.reads, p.views)}% read</td></tr>)}</tbody></table>
      </div>
      <div>
        <div className="panel"><h2>Drafts & scheduled <Link href="/admin/posts?tab=drafts">All</Link></h2>
          {!drafts.length && <p className="help">No drafts.</p>}
          {drafts.map(d => <div key={d.id} style={{ padding: '6px 0' }}><Link href={`/admin/posts/${d.id}`} style={{ fontWeight: 600 }}>{d.title || 'Untitled'}</Link><div className="help" style={{ margin: 0 }}>{d.status === 'scheduled' ? <LocalTime iso={d.scheduled_at} f="datetime" prefix="Scheduled for " /> : <LocalTime iso={d.updated_at} f="ago" prefix="Edited " />}</div></div>)}
        </div>
        <div className="panel"><h2>New subscribers <Link href="/admin/subscribers">All</Link></h2>
          {recentSubs.map(s => <div key={s.email} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 14 }}><span>{s.email}</span><span className="help" style={{ margin: 0 }}><LocalTime iso={s.created_at} f="ago" /></span></div>)}
        </div>
      </div>
    </div>
  </>);
}
