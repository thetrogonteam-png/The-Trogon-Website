import { redirect } from 'next/navigation';
import { Header } from '@/components/Header';
import { getSettings } from '@/lib/settings';
import { currentUser } from '@/lib/auth';
export const metadata = { title: 'Plans' };
export const dynamic = 'force-dynamic';
// Paid plans are dormant. When turned on (Dashboard → Settings, needs Stripe keys), this page offers them.
export default async function Plans() {
  const s = await getSettings();
  if (!s.paidPlansEnabled) redirect('/signup');
  const u = await currentUser();
  return (<><Header /><main id="main" className="wrap"><div className="auth" style={{ maxWidth: 640 }}>
    <h1>Support The Trogon</h1><p className="sub">Choose a plan.</p>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      {(['monthly', 'yearly'] as const).map(p => (
        <form key={p} method="post" action="/api/stripe/checkout" className="card" style={{ textAlign: 'center' }}>
          <input type="hidden" name="plan" value={p} /><h2 style={{ marginTop: 0, textTransform: 'capitalize' }}>{p}</h2>
          <button className="btn wide" disabled={!u}>{u ? 'Continue' : 'Sign in first'}</button>
        </form>))}
    </div>
  </div></main></>);
}
