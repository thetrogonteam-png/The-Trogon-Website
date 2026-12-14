import Link from 'next/link';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { Header } from '@/components/Header';
import { SignupForm } from '@/components/client';
import { currentUser, safeNext } from '@/lib/auth';
import { Mark } from '@/components/Mark';
export const metadata = { title: 'Sign up', description: 'Create a free account: read the full Trogon archive and get new articles by email.' };
export default async function Signup({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // after signing up, people go back to the page they were on (passed as ?next=, or the page that linked here)
  let back = (await searchParams).next;
  if (!back) { try { const ref = new URL((await headers()).get('referer') || ''); if (ref.host === (await headers()).get('host') && !/^\/(signup|login|forgot|reset|auth)/.test(ref.pathname)) back = ref.pathname + ref.search; } catch {} }
  const next = safeNext(back, '/');
  if (await currentUser()) redirect(next);
  return (<><Header /><main id="main" className="wrap"><div className="auth">
    <Mark className="mark-block" style={{ width: 64, display: 'block', margin: '0 auto 10px' }} />
    <h1>Sign up</h1>
    <p className="sub">Free. Read every article in the archive and get new analysis in your inbox.</p>
    <SignupForm next={next} withName />
    <p className="fine" style={{ textAlign: 'center' }}>By signing up you agree to our <Link href="/p/terms">Terms</Link> and <Link href="/p/privacy">Privacy Policy</Link>. You can delete your account anytime in Settings.</p>
    <p className="alt">Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></p>
  </div></main></>);
}
