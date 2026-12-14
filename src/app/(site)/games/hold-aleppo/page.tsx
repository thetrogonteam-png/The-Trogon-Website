import Link from 'next/link';
import { Header } from '@/components/Header';
import { HoldAleppo } from '@/components/games/HoldAleppo';
import { currentUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { SITE } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Hold Aleppo', description: 'Defend the citadel of Aleppo: complete rows to drive back the militants. A game from The Trogon.', openGraph: { images: [{ url: '/games/hold-aleppo-card.png' }] } };

export default async function HoldAleppoPage() {
  const user = await currentUser();
  const best = user ? Object.fromEntries((await q<{ level: string; best: number }>(`SELECT level, best FROM game_scores WHERE user_id=$1 AND game='hold-aleppo'`, [user.id])).map(r => [r.level, r.best])) : {};
  return (<>
    <Header active="games" />
    <main id="main" className="wrap ft-page">
      <div className="ft-head"><p className="kicker">Games</p><h1>Hold Aleppo</h1><p>Militants are closing in on the old city. Hold the citadel: complete rows to drive them back, wave after wave.</p></div>
      {user ? <HoldAleppo initialBest={best} shareUrl={`${SITE.url}/games/hold-aleppo`} /> : (
        <div className="ft-locked">
          <img src="/games/hold-aleppo-card.png" alt="Hold Aleppo: paper blocks stacked inside the walls of Aleppo’s citadel" />
          <div><h2>Sign up to play</h2><p>Games are free for everyone with a Trogon account. Your best scores are saved to your account.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}><Link className="btn" href="/signup?next=/games/hold-aleppo">Sign up</Link><Link className="btn ghost" href="/login?next=/games/hold-aleppo">Sign in</Link></div></div>
        </div>
      )}
    </main>
  </>);
}
