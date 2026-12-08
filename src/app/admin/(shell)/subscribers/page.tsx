import Link from 'next/link';
import { q, one } from '@/lib/db';
import { fmtDate } from '@/lib/util';
import { SubscriberActions } from '@/components/admin/SubscriberActions';
import { addSubscribers } from '@/app/admin/actions';

type U = { id: number; email: string; name: string | null; plan: string; email_pref: string; banned: boolean; source: string; created_at: string; last_seen_at: string | null; email_verified_at: string | null };
const PER = 50;
export default async function Subscribers({ searchParams }: { searchParams: Promise<{ q?: string; f?: string; page?: string; added?: string }> }) {
  const sp = await searchParams;
  const term = (sp.q || '').trim().toLowerCase();
  const page = Math.max(1, Number(sp.page) || 1);
  const filters: Record<string, string> = { all: '', active: `AND email_pref<>'none' AND NOT banned`, unsubscribed: `AND email_pref='none'`, banned: 'AND banned', substack: `AND source='substack'`, comp: `AND plan='comp'` };
  const f = sp.f && sp.f in filters ? sp.f : 'all';
  const where = `role='reader' ${filters[f]} ${term ? `AND (email ILIKE $1 OR name ILIKE $1)` : ''}`;
  const params = term ? [`%${term}%`] : [];
  const [rows, total, stats] = await Promise.all([
    q<U>(`SELECT id, email, name, plan, email_pref, banned, source, created_at, last_seen_at, email_verified_at FROM users WHERE ${where} ORDER BY created_at DESC LIMIT ${PER} OFFSET ${(page - 1) * PER}`, params),
    one<{ n: number }>(`SELECT count(*)::int n FROM users WHERE ${where}`, params),
    one<{ all: number; emailable: number; week: number }>(`SELECT count(*)::int "all", count(*) FILTER (WHERE email_pref<>'none' AND NOT banned)::int emailable, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int week FROM users WHERE role='reader'`),
  ]);
  const qs = (p: Record<string, string | number>) => '?' + new URLSearchParams({ ...(term ? { q: term } : {}), f, ...p } as any).toString();
  return (<>
    <div className="adm-head"><div><h1>Subscribers</h1><p>{stats!.all.toLocaleString()} total · {stats!.emailable.toLocaleString()} receive emails · +{stats!.week} this week</p></div>
      <a className="abtn" href={`/api/admin/subscribers.csv${qs({})}`}>Export CSV</a></div>
    {sp.added && <div className="notice">Added {sp.added} subscriber(s). Existing emails were skipped.</div>}
    <nav className="tabs">{Object.keys(filters).map(k => <Link key={k} href={`/admin/subscribers?f=${k}`} aria-current={f === k ? 'page' : undefined} style={{ textTransform: 'capitalize' }}>{k}</Link>)}</nav>
    <form className="toolbar-row"><input type="hidden" name="f" value={f} /><input className="field" name="q" defaultValue={term} placeholder="Search by email or name" style={{ maxWidth: 320 }} /><button className="abtn">Search</button><span className="help" style={{ margin: '0 0 0 auto' }}>{total!.n.toLocaleString()} shown</span></form>
    <div className="rows" style={{ overflowX: 'auto' }}>
      <table className="data"><thead><tr><th>Email</th><th>Joined</th><th>Email</th><th>Source</th><th></th></tr></thead>
        <tbody>{rows.map(u => (
          <tr key={u.id}>
            <td><strong>{u.email}</strong>{u.name && <div className="help" style={{ margin: 0 }}>{u.name}</div>}
              <div style={{ display: 'flex', gap: 4, marginTop: 3 }}>{u.banned && <span className="pill">Banned</span>}{u.plan === 'comp' && <span className="pill lead">Comp</span>}{u.plan === 'paid' && <span className="pill pub">Paid</span>}{!u.email_verified_at && u.source === 'signup' && <span className="pill">Unconfirmed</span>}</div></td>
            <td>{fmtDate(u.created_at)}</td>
            <td>{u.email_pref === 'none' ? 'Unsubscribed' : u.email_pref === 'following' ? 'Followed sections' : 'All articles'}</td>
            <td style={{ textTransform: 'capitalize' }}>{u.source}</td>
            <td><SubscriberActions id={u.id} banned={u.banned} comp={u.plan === 'comp'} /></td>
          </tr>))}</tbody></table>
      {!rows.length && <div className="empty-state"><h3>No subscribers match</h3></div>}
    </div>
    <nav className="pager" style={{ fontFamily: 'var(--sans)' }}>{page > 1 ? <Link href={qs({ page: page - 1 })}>Previous</Link> : <span />}{page * PER < total!.n ? <Link href={qs({ page: page + 1 })}>Next</Link> : <span />}</nav>
    <details className="panel"><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Add subscribers manually</summary>
      <form action={addSubscribers} style={{ marginTop: 12 }}><textarea className="field" name="emails" rows={4} placeholder="Paste email addresses, separated by commas or new lines" />
        <p className="help">Only add people who asked to receive The Trogon. To bring in your Substack list, use <Link href="/admin/import" style={{ color: 'var(--teal)' }}>Import</Link>.</p>
        <button className="abtn primary" style={{ marginTop: 8 }}>Add</button></form></details>
  </>);
}
