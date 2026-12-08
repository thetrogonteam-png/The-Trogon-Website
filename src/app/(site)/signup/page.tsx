import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { SubscribeForm } from '@/components/client';
import { currentUser, safeNext } from '@/lib/auth';
export const metadata = { title: 'Subscribe free', description: 'Get every Trogon article in your inbox and read the full archive. Free.' };
export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next, '/');
  if (await currentUser()) redirect(next);
  return (<><Header /><main id="main" className="wrap"><div className="auth">
    <img src="/brand/mark.png" alt="" style={{ width: 64, display: 'block', margin: '0 auto 10px' }} />
    <h1>Subscribe to The Trogon</h1>
    <p className="sub">Free. New analysis in your inbox, plus full access to the archive, saved articles and comments.</p>
    <SubscribeForm next={next} withName />
    <p className="fine" style={{ textAlign: 'center' }}>By subscribing you agree to our <Link href="/p/terms">Terms</Link> and <Link href="/p/privacy">Privacy Policy</Link>. Unsubscribe anytime.</p>
    <p className="alt">Already subscribed? <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></p>
  </div></main></>);
}
