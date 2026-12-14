import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { q, one } from '@/lib/db';
import { SubscriberActions } from '@/components/admin/SubscriberActions';
import { deleteImportedSubscribers, saveWelcomeEmail, addSubscribers } from '@/app/admin/actions';
import { latestForEmail } from '@/lib/newsletter';
import { WelcomeEmailEditor } from '@/components/admin/WelcomeEmailEditor';
import { getSettings } from '@/lib/settings';
import { emailConfigured } from '@/lib/email';

type U = { id: number; role: string; email: string; name: string | null; plan: string; email_pref: string; banned: boolean; source: string; created_at: string; last_seen_at: string | null; email_verified_at: string | null; has_account: boolean };
const PER = 50;
export default async function Subscribers({ searchParams }: { searchParams: Promise<{ q?: string; f?: string; page?: string; added?: string; welcome?: string }> }) {
  const sp = await searchParams;
  const term = (sp.q || '').trim().toLowerCase();
  const page = Math.max(1, Number(sp.page) || 1);
  const filters: Record<string, string> = { all: '', active: `AND email_pref<>'none' AND NOT banned`, 'emails paused': `AND email_pref='none'`, banned: 'AND banned' };
  const f = sp.f && sp.f in filters ? sp.f : 'all';
  const where = `role IN ('reader','admin') ${filters[f]} ${term ? `AND (email ILIKE $1 OR name ILIKE $1)` : ''}`;
  const params = term ? [`%${term}%`] : [];
  const imported = (await one<{ n: number }>(`SELECT count(*)::int n FROM users WHERE source='substack'`))!.n;
  const [rows, total, stats] = await Promise.all([
    q<U>(`SELECT id, role, email, name, plan, email_pref, banned, source, created_at, last_seen_at, email_verified_at, password_hash IS NOT NULL AS has_account FROM users WHERE ${where} ORDER BY created_at DESC LIMIT ${PER} OFFSET ${(page - 1) * PER}`, params),
    one<{ n: number }>(`SELECT count(*)::int n FROM users WHERE ${where}`, params),
    one<{ all: number; emailable: number; week: number }>(`SELECT count(*)::int "all", count(*) FILTER (WHERE email_pref<>'none' AND NOT banned)::int emailable, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int week FROM users WHERE role IN ('reader','admin')`),
  ]);
  const qs = (p: Record<string, string | number>) => '?' + new URLSearchParams({ ...(term ? { q: term } : {}), f, ...p } as any).toString();
  const [st, latest] = await Promise.all([getSettings(), latestForEmail()]);
  return (<>
    <div className="adm-head"><div><h1>Accounts</h1><p>{stats!.all.toLocaleString()} total · {stats!.emailable.toLocaleString()} receive emails · +{stats!.week} this week</p></div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><a className="abtn primary" href="#add">Add emails</a><a className="abtn" href="#welcome">Welcome email</a><a className="abtn" href={`/api/admin/subscribers.csv${qs({})}`}>Export CSV</a></div></div>
    <form id="add" action={addSubscribers} className="panel add-emails">
      <h2>Add emails</h2>
      <p className="help">Paste any number of email addresses, separated by commas, spaces or new lines. They’ll get new articles by email like everyone else. Nobody is told they were added, and no welcome email is sent. If one of them makes an account later, it’s set up under the same email.</p>
      <textarea className="field" name="emails" rows={5} placeholder={'name@example.com, another@example.com\nthird@example.com'} required />
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}><button className="abtn primary">Add to the email list</button><a className="abtn" href="/admin/subscribers">Cancel</a></div>
    </form>
    {sp.added && <div className="notice">Added {sp.added} email address{sp.added === '1' ? '' : 'es'}. Any that were already on the list were left as they were.</div>}
    {imported > 0 && <form action={deleteImportedSubscribers} className="notice" style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
      <span>{imported.toLocaleString()} email addresses were imported from Substack earlier. Remove them so only people who signed up here are on your list?</span>
      <button className="abtn danger">Remove imported addresses</button></form>}
    <nav className="tabs">{Object.keys(filters).map(k => <Link key={k} href={`/admin/subscribers?f=${k}`} aria-current={f === k ? 'page' : undefined} style={{ textTransform: 'capitalize' }}>{k}</Link>)}</nav>
    <form className="toolbar-row"><input type="hidden" name="f" value={f} /><input className="field" name="q" defaultValue={term} placeholder="Search by email or name" style={{ maxWidth: 320 }} /><button className="abtn">Search</button><span className="help" style={{ margin: '0 0 0 auto' }}>{total!.n.toLocaleString()} shown</span></form>
    <div className="rows" style={{ overflowX: 'auto' }}>
      <table className="data"><thead><tr><th>Email</th><th>Joined</th><th>Email</th><th>Source</th><th></th></tr></thead>
        <tbody>{rows.map(u => (
          <tr key={u.id}>
            <td><strong>{u.email}</strong>{u.role === 'admin' && <span className="pill lead" style={{ marginLeft: 6 }}>You (editor)</span>}{u.name && <div className="help" style={{ margin: 0 }}>{u.name}</div>}
              <div style={{ display: 'flex', gap: 4, marginTop: 3 }}>{u.banned && <span className="pill">Banned</span>}{u.plan === 'comp' && <span className="pill lead">Comp</span>}{u.plan === 'paid' && <span className="pill pub">Paid</span>}{!u.has_account && u.role !== 'admin' && <span className="pill" title="On the email list without an account yet">Email only</span>}</div></td>
            <td><LocalTime iso={u.created_at} f="day" /></td>
            <td>{u.email_pref === 'none' ? 'Paused' : u.email_pref === 'following' ? 'Followed sections' : 'All articles'}</td>
            <td>{u.source === 'signup' ? 'Signed up' : u.source === 'manual' ? (u.has_account ? 'Added, then signed up' : 'Added by you') : u.source === 'substack' ? (u.has_account ? 'Imported, then signed up' : 'Imported') : u.source}</td>
            <td>{u.role !== 'admin' && <SubscriberActions id={u.id} banned={u.banned} comp={u.plan === 'comp'} />}</td>
          </tr>))}</tbody></table>
      {!rows.length && <div className="empty-state"><h3>No accounts match</h3></div>}
    </div>
    <nav className="pager" style={{ fontFamily: 'var(--sans)' }}>{page > 1 ? <Link href={qs({ page: page - 1 })}>Previous</Link> : <span />}{page * PER < total!.n ? <Link href={qs({ page: page + 1 })}>Next</Link> : <span />}</nav>
    <WelcomeEmailEditor action={saveWelcomeEmail} subject={st.welcomeSubject} heading={st.welcomeHeading} body={st.welcomeBody} saved={sp.welcome === 'saved'} emailReady={emailConfigured()} latest={latest} />
    
  </>);
}
