import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { LoginForm } from '@/components/AuthForms';
import { currentUser, safeNext } from '@/lib/auth';
export const metadata = { title: 'Sign in', robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; e?: string }> }) {
  const sp = await searchParams; const next = safeNext(sp.next, '/');
  if (await currentUser()) redirect(next);
  return (<><Header /><main id="main" className="wrap"><div className="auth">
    <h1>Sign in</h1><p className="sub">Welcome back to The Trogon.</p>
    {sp.e === 'link' && <div className="notice err">That sign-in link has expired or was already used. Request a new one below.</div>}
    <LoginForm next={next} />
    <p className="alt">New here? <Link href={`/signup?next=${encodeURIComponent(next)}`}>Subscribe free</Link></p>
  </div></main></>);
}
