import Link from 'next/link';
import { Header } from '@/components/Header';
import { Tracker } from '@/components/client';
import { HomeView } from '@/components/home/HomeView';
import { latest, lockedSet, popular, type PostTeaser } from '@/lib/posts';
import { currentUser } from '@/lib/auth';
import { publishedLayout, draftLayout } from '@/lib/homeStore';
import { resolveLayout, forReaders, type Article } from '@/lib/homeLayout';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const user = await currentUser();
  const preview = (await searchParams).preview === 'draft' && user?.role === 'admin';
  const [posts, pop, layout] = await Promise.all([latest(200), popular(14, 20), (preview ? draftLayout().then(d => d.layout) : publishedLayout()).then(l => forReaders(l))]);
  if (!posts.length) return (<><Header /><main id="main" className="wrap"><div className="empty">The first articles are on their way.</div></main></>);
  const articles = posts as unknown as Article[];
  const resolved = resolveLayout(layout, articles, pop.map(p => p.id));
  const shown = [...new Set([...resolved.values()].flat())];
  const mostRead = pop as unknown as Article[];
  const locked = await lockedSet([...shown, ...mostRead] as unknown as PostTeaser[], user);
  return (<>
    {preview && <div className="preview-bar">Previewing your draft home page. Readers still see the published one. <Link href="/admin/home">Back to the builder</Link></div>}
    <Header />
    <main id="main" className="wrap">
      <HomeView layout={layout} resolved={resolved} locked={locked} signedIn={!!user} mostRead={mostRead} />
      <Tracker path="/" />
    </main>
  </>);
}
