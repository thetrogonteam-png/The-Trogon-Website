import Link from 'next/link';
import { Header } from '@/components/Header';
import { PushToggle } from '@/components/client';
import { requireUser } from '@/lib/auth';
import { SECTIONS } from '@/lib/config';
import { Mark } from '@/components/Mark';
export const metadata = { title: 'Welcome', robots: { index: false } };
export default async function Welcome() {
  await requireUser('/welcome');
  return (<><Header /><main id="main" className="wrap"><div className="auth" style={{ maxWidth: 520 }}>
    <Mark className="mark-block" style={{ width: 64, display: 'block', margin: '0 auto 10px' }} />
    <h1>You’re signed up</h1>
    <p className="sub">You can now read the full archive, and new articles will arrive in your inbox. We’ve sent you a welcome email; click the link in it to confirm your address.</p>
    <div className="card"><p className="lbl">Get a notification when we publish</p><PushToggle vapidKey={process.env.VAPID_PUBLIC_KEY || null} /></div>
    <div className="card"><p className="lbl">Follow the sections you care about</p>{SECTIONS.filter(s => s.slug !== 'announcements').map(s => <Link key={s.slug} className="btn ghost small" style={{ margin: '0 6px 6px 0' }} href={`/s/${s.slug}`}>{s.name}</Link>)}</div>
    <p className="alt"><Link href="/">Go to the front page</Link></p>
  </div></main></>);
}
