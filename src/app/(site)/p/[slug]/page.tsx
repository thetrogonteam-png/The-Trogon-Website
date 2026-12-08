import type { Metadata } from 'next';
import { LocalTime } from '@/components/LocalTime';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { one } from '@/lib/db';
import { renderArticle } from '@/lib/render';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string }> };
const get = (slug: string) => one<{ title: string; content_html: string; updated_at: string }>(`SELECT title, content_html, updated_at FROM pages WHERE slug=$1`, [slug]);
export async function generateMetadata({ params }: P): Promise<Metadata> { const p = await get((await params).slug); return p ? { title: p.title } : {}; }
export default async function StaticPage({ params }: P) {
  const p = await get((await params).slug); if (!p) notFound();
  return (<>
    <Header />
    <main id="main" className="wrap"><div className="static">
      <h1>{p.title}</h1>
      <div className="prose" dangerouslySetInnerHTML={{ __html: renderArticle(p.content_html).html }} />
      <p className="fine">Last updated <LocalTime iso={p.updated_at} /></p>
    </div></main>
  </>);
}
