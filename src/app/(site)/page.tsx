import Link from 'next/link';
import { Header } from '@/components/Header';
import { Story } from '@/components/Story';
import { Tracker, SubscribeForm } from '@/components/client';
import { BriefsRail } from '@/components/BriefsRail';
import { latest, lockedSet, popular } from '@/lib/posts';
import { currentUser } from '@/lib/auth';
import { SECTIONS } from '@/lib/config';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [user, posts, mostRead] = await Promise.all([currentUser(), latest(40), popular(14, 5)]);
  const locked = await lockedSet(posts, user);
  if (!posts.length) return (<><Header /><main id="main" className="wrap"><div className="empty">The first articles are on their way.</div></main></>);

  const pinned = posts.find(p => p.pinned);
  const lead = pinned ?? posts[0];
  const rest = posts.filter(p => p.id !== lead.id);
  const second = rest.slice(0, 4);
  const more = rest.slice(4, 8);
  const shown = new Set([lead.id, ...second.map(p => p.id), ...more.map(p => p.id)]);
  const bySection = SECTIONS.map(s => ({ s, items: posts.filter(p => p.section === s.slug && !shown.has(p.id)).slice(0, 3) })).filter(x => x.items.length);

  return (<>
    <Header />
    <main id="main" className="wrap">
      <section className="front" aria-label="Top stories">
        <div><Story p={lead} size="xl" image="wide" locked={locked.has(lead.id)} /></div>
        <div className="stack">
          {second.map((p, i) => <Story key={p.id} p={p} size={i === 0 ? 'l' : 'm'} image={i === 0 ? 'photo' : false} locked={locked.has(p.id)} />)}
        </div>
        <BriefsRail />
      </section>

      {more.length > 0 && (
        <section className="band" aria-labelledby="latest-h">
          <h2 className="band-title" id="latest-h">Latest <Link href="/archive">All articles</Link></h2>
          <div className="grid-4">{more.map(p => <Story key={p.id} p={p} size="s" image="photo" locked={locked.has(p.id)} />)}</div>
        </section>
      )}

      {!user && (
        <section className="cta-band" aria-label="Subscribe">
          <img src="/brand/mark.png" alt="" />
          <div><h2>Read the full archive, free</h2><p>Subscribe with your email to read every article and get new analysis in your inbox.</p></div>
          <SubscribeForm next="/" compact />
        </section>
      )}

      {(bySection.length > 0 || mostRead.length > 0) && (
        <div className="band" style={{ display: 'grid', gridTemplateColumns: mostRead.length ? 'minmax(0,3fr) minmax(0,1fr)' : '1fr', gap: 32 }}>
          <div>
            {bySection.map(({ s, items }) => (
              <section key={s.slug} style={{ marginBottom: 28 }} aria-labelledby={`sec-${s.slug}`}>
                <h2 className="band-title" id={`sec-${s.slug}`}>{s.name} <Link href={`/s/${s.slug}`}>More</Link></h2>
                <div className="grid-3">{items.map(p => <Story key={p.id} p={p} size="s" image="photo" kicker={false} locked={locked.has(p.id)} />)}</div>
              </section>
            ))}
          </div>
          {mostRead.length > 0 && (
            <aside className="popular" aria-labelledby="pop-h">
              <h2 className="band-title" id="pop-h">Most read</h2>
              <ol>{mostRead.map(p => <li key={p.id}><Link className="hed hed-s" href={`/a/${p.slug}`}>{p.title}</Link></li>)}</ol>
            </aside>
          )}
        </div>
      )}
      <Tracker path="/" />
    </main>
  </>);
}
