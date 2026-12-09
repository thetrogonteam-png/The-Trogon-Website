import Link from 'next/link';
import { Header } from '@/components/Header';
import { OilRun } from '@/components/games/OilRun';
import { currentUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { SITE } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Oil Run', description: 'Haul oil through the Mediterranean, the Red Sea and the Strait of Hormuz. A game from The Trogon.', openGraph: { images: [{ url: '/games/oilrun-card.png' }] } };

export default async function OilRunPage() {
  const user = await currentUser();
  const best = user ? Object.fromEntries((await q<{ level: string; best: number }>(`SELECT level, best FROM game_scores WHERE user_id=$1 AND game='oil-run'`, [user.id])).map(r => [r.level, r.best])) : {};
  return (<>
    <Header active="games" />
    <main id="main" className="wrap ft-page">
      <div className="ft-head"><p className="kicker">Games</p><h1>Oil Run</h1><p>Steer a tug through the Mediterranean, the Red Sea and the Strait of Hormuz. Collect oil, grow your convoy of barges, and set a personal best on each sea.</p></div>
      {user ? <OilRun initialBest={best} shareUrl={`${SITE.url}/games/oil-run`} /> : (
        <div className="ft-locked">
          <img src="/games/oilrun-card.png" alt="Oil Run: a teal tugboat towing oil barges between islands" />
          <div><h2>Sign up to play</h2><p>Games are free for everyone with a Trogon account. Your best scores are saved to your account.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}><Link className="btn" href="/signup?next=/games/oil-run">Sign up</Link><Link className="btn ghost" href="/login?next=/games/oil-run">Sign in</Link></div></div>
        </div>
      )}
    </main>
  </>);
}
