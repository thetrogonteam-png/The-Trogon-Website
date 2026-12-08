import { q } from '@/lib/db';
import { draftLayout } from '@/lib/homeStore';
import { popular } from '@/lib/posts';
import { SECTIONS } from '@/lib/config';
import { HomeBuilder } from '@/components/admin/HomeBuilder';

export const metadata = { title: 'Home page builder' };
export default async function HomeBuilderPage() {
  const [draft, articles, pop] = await Promise.all([
    draftLayout(),
    q(`SELECT id, slug, title, subtitle, section, published_at, COALESCE(cover_image, substring(content_html from '<img[^>]*src="([^"]+)"')) AS thumb
       FROM posts WHERE status='published' ORDER BY published_at DESC LIMIT 400`),
    popular(14, 20),
  ]);
  return <HomeBuilder initial={JSON.parse(JSON.stringify(draft.layout))} hasDraft={draft.differs} articles={JSON.parse(JSON.stringify(articles))}
    popularIds={pop.map(p => p.id)} sections={SECTIONS.map(s => ({ slug: s.slug, name: s.name }))} />;
}
