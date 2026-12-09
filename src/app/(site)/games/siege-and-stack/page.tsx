import Link from 'next/link';
import { Header } from '@/components/Header';
import { SiegeStack } from '@/components/games/SiegeStack';
import { currentUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { SITE } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Siege & Stack', description: 'Build the fort wall before the horde arrives. A game from The Trogon.', openGraph: { images: [{ url: '/games/siege-card.png' }] } };

export default async function SiegePage() {
  const user = await currentUser();
  const best = user ? Object.fromEntries((await q<{ level: string; best: number }>(`SELECT level, best FROM game_scores WHERE user_id=$1 AND game='siege-stack'`, [user.id])).map(r => [r.level, r.best])) : {};
  return (<>
    <Header active="games" />
    <main id="main" className="wrap ft-page">
      <div className="ft-head"><p className="kicker">Games</p><h1>Siege &amp; Stack</h1><p>The horde is coming across the desert. Stack the fort wall past the hold line before the timer runs out, and watch out for rows in a single colour.</p></div>
      {user ? <SiegeStack initialBest={best} shareUrl={`${SITE.url}/games/siege-and-stack`} /> : (
        <div className="ft-locked">
          <img src="/games/siege-card.png" alt="Siege & Stack: a paper fort wall built from coloured blocks in the desert" />
          <div><h2>Sign up to play</h2><p>Games are free for everyone with a Trogon account. Your best scores are saved to your account.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}><Link className="btn" href="/signup?next=/games/siege-and-stack">Sign up</Link><Link className="btn ghost" href="/login?next=/games/siege-and-stack">Sign in</Link></div></div>
        </div>
      )}
    </main>
  </>);
}
