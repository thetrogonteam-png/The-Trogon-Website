import Link from 'next/link';
import { Header } from '@/components/Header';
import { Minesweeper } from '@/components/games/Minesweeper';
import { currentUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { SITE } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Minesweeper', description: 'Clear the fields of Iraq, the Strait of Hormuz and Syria. A game from The Trogon.', openGraph: { images: [{ url: '/games/minesweeper-card.png' }] } };

export default async function MinesweeperPage() {
  const user = await currentUser();
  const best = user ? Object.fromEntries((await q<{ level: string; best: number }>(`SELECT level, best FROM game_scores WHERE user_id=$1 AND game='minesweeper'`, [user.id])).map(r => [r.level, r.best])) : {};
  return (<>
    <Header active="games" />
    <main id="main" className="wrap ft-page">
      <div className="ft-head"><p className="kicker">Games</p><h1>Minesweeper</h1><p>Clear roadside bombs in Iraq, sea mines in the Strait of Hormuz and landmines in Syria. Set a best score and a best time on each map.</p></div>
      {user ? <Minesweeper initialBest={best} shareUrl={`${SITE.url}/games/minesweeper`} /> : (
        <div className="ft-locked">
          <img src="/games/minesweeper-card.png" alt="Minesweeper: a paper map of the Strait of Hormuz under a grid of squares" />
          <div><h2>Sign up to play</h2><p>Games are free for everyone with a Trogon account. Your best scores are saved to your account.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}><Link className="btn" href="/signup?next=/games/minesweeper">Sign up</Link><Link className="btn ghost" href="/login?next=/games/minesweeper">Sign in</Link></div></div>
        </div>
      )}
    </main>
  </>);
}
