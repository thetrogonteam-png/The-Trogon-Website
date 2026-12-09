import Link from 'next/link';
import { Header } from '@/components/Header';
import { FlappingTrogon } from '@/components/games/FlappingTrogon';
import { currentUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { SITE } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Flapping Trogon', description: 'Fly the Trogon over Jerusalem, Cairo, Dubai and Tehran. A game from The Trogon.', openGraph: { images: [{ url: '/games/flapping-card.png' }] } };

export default async function FlappingPage() {
  const user = await currentUser();
  const best = user ? Object.fromEntries((await q<{ level: string; best: number }>(`SELECT level, best FROM game_scores WHERE user_id=$1 AND game='flapping-trogon'`, [user.id])).map(r => [r.level, r.best])) : {};
  return (<>
    <Header active="games" />
    <main id="main" className="wrap ft-page">
      <div className="ft-head"><p className="kicker">Games</p><h1>Flapping Trogon</h1><p>Fly over Jerusalem, Cairo, Dubai and Tehran. Clear the gaps, grab the articles, and set a personal best in each city.</p></div>
      {user ? <FlappingTrogon initialBest={best} shareUrl={`${SITE.url}/games/flapping-trogon`} /> : (
        <div className="ft-locked">
          <img src="/games/flapping-card.png" alt="Flapping Trogon: the Trogon bird flying between buildings" />
          <div><h2>Sign up to play</h2><p>Games are free for everyone with a Trogon account. Your best scores are saved to your account.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}><Link className="btn" href="/signup?next=/games/flapping-trogon">Sign up</Link><Link className="btn ghost" href="/login?next=/games/flapping-trogon">Sign in</Link></div></div>
        </div>
      )}
    </main>
  </>);
}
