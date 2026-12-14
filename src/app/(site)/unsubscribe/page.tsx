import { Header } from '@/components/Header';
import { one } from '@/lib/db';
import Link from 'next/link';
import { redirect } from 'next/navigation';
export const metadata = { title: 'Unsubscribe', robots: { index: false } };
export const dynamic = 'force-dynamic';
async function unsub(fd: FormData) { 'use server'; const t = String(fd.get('t') || ''); await one(`UPDATE users SET email_pref='none' WHERE unsubscribe_token=$1 RETURNING id`, [t]); redirect(`/unsubscribe?t=${encodeURIComponent(t)}`); }
async function resub(fd: FormData) { 'use server'; const t = String(fd.get('t') || ''); await one(`UPDATE users SET email_pref='all' WHERE unsubscribe_token=$1 RETURNING id`, [t]); redirect(`/unsubscribe?t=${encodeURIComponent(t)}`); }
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t = '' } = await searchParams;
  const u = await one<{ email: string; email_pref: string }>(`SELECT email, email_pref FROM users WHERE unsubscribe_token=$1`, [t]);
  return (<><Header /><main id="main" className="wrap"><div className="auth">
    <h1>Unsubscribe</h1>
    {!u ? <p className="sub">This link isn’t valid. Try the link in a more recent email from The Trogon.</p>
      : u.email_pref === 'none' ? (<form action={resub}><input type="hidden" name="t" value={t} /><p className="sub">You’re unsubscribed. {u.email} won’t receive any more emails from The Trogon. You can still read it at <Link href="/">thetrogon.com</Link>.</p><button className="btn ghost wide">Changed your mind? Subscribe again</button></form>)
      : (<form action={unsub}><input type="hidden" name="t" value={t} /><p className="sub">Stop sending new articles to {u.email}?</p><button className="btn wide">Unsubscribe</button></form>)}
  </div></main></>);
}
