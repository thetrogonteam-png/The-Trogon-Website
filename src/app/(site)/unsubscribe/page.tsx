import { Header } from '@/components/Header';
import { one } from '@/lib/db';
import Link from 'next/link';
import { redirect } from 'next/navigation';
export const metadata = { title: 'Unsubscribe', robots: { index: false } };
export const dynamic = 'force-dynamic';
async function unsub(fd: FormData) { 'use server'; const t = String(fd.get('t') || ''); await one(`UPDATE users SET email_pref='none' WHERE unsubscribe_token=$1 RETURNING id`, [t]); redirect(`/unsubscribe?t=${encodeURIComponent(t)}`); }
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const { t = '' } = await searchParams;
  const u = await one<{ email: string; email_pref: string }>(`SELECT email, email_pref FROM users WHERE unsubscribe_token=$1`, [t]);
  return (<><Header /><main id="main" className="wrap"><div className="auth">
    <h1>Email preferences</h1>
    {!u ? <p className="sub">This link isn’t valid. <Link href="/account">Manage your email from your account</Link>.</p>
      : u.email_pref === 'none' ? <p className="sub">{u.email} won’t receive any more emails from The Trogon. Your account and archive access stay active. Changed your mind? <Link href="/account">Turn emails back on</Link>.</p>
      : (<form action={unsub}><input type="hidden" name="t" value={t} /><p className="sub">Stop emailing new articles to {u.email}? You’ll keep full access to the archive.</p><button className="btn wide">Unsubscribe</button></form>)}
  </div></main></>);
}
