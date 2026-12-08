import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { AccountForm, PasswordForm } from '@/components/AuthForms';
import { PushToggle } from '@/components/client';
import { signOut, deleteAccount } from '@/app/actions';
import { SECTIONS } from '@/lib/config';

export const dynamic = 'force-dynamic';
export default async function Account({ searchParams }: { searchParams: Promise<{ reset?: string; delete?: string }> }) {
  const u = await requireUser('/account');
  const sp = await searchParams;
  const [row, follows] = await Promise.all([
    one<{ password_hash: string | null; email_verified_at: string | null }>(`SELECT password_hash, email_verified_at FROM users WHERE id=$1`, [u.id]),
    q<{ section: string }>(`SELECT section FROM follows WHERE user_id=$1`, [u.id]),
  ]);
  return (<>
    <h1>Your account</h1>
    {sp.reset && <div className="notice">Your password has been changed.</div>}
    <p style={{ margin: '-8px 0 20px', color: 'var(--muted)' }}>{u.email} · Subscriber since <LocalTime iso={u.created_at} />{!row?.email_verified_at && ' · Email not yet confirmed (check your inbox for our welcome email)'}</p>
    <h2>Email and notifications</h2>
    <AccountForm name={u.name || ''} pref={u.email_pref} push={u.push_pref} />
    <div className="card"><p className="lbl">Push notifications on this device</p><PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY || null} /></div>
    <h2>Sections you follow</h2>
    <div className="card">{follows.length ? follows.map(f => <Link key={f.section} href={`/s/${f.section}`} className="btn ghost small" style={{ margin: '0 6px 6px 0' }}>{SECTIONS.find(s => s.slug === f.section)?.name}</Link>) : <p style={{ margin: 0 }}>You don’t follow any sections yet. Open a section and press Follow.</p>}</div>
    <h2>Password</h2>
    <p className="fine" style={{ marginTop: -6 }}>Optional. You can always sign in with an emailed link instead.</p>
    <PasswordForm hasPassword={!!row?.password_hash} />
    <h2>Your data</h2>
    <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <a className="btn ghost small" href="/api/account/export">Download my data</a>
      <form action={signOut}><button className="btn ghost small">Sign out</button></form>
    </div>
    {u.role !== 'admin' && (
      <details className="card">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Delete my account</summary>
        <p>This permanently deletes your account, saved articles, history and comments. Type your email to confirm.</p>
        {sp.delete === 'mismatch' && <div className="notice err">The email you typed didn’t match.</div>}
        <form action={deleteAccount} style={{ display: 'flex', gap: 8 }}><input className="field" name="confirm" placeholder={u.email} /><button className="btn" style={{ background: 'var(--danger)', borderColor: 'var(--danger)' }}>Delete</button></form>
      </details>
    )}
  </>);
}
