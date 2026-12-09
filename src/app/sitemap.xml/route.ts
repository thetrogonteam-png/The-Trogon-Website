import { q } from '@/lib/db';
import { SITE, SECTIONS } from '@/lib/config';
export const dynamic = 'force-dynamic';
export async function GET() {
  const [posts, pages] = await Promise.all([
    q<{ slug: string; updated_at: string }>(`SELECT slug, CASE WHEN display_date IS NOT NULL THEN published_at ELSE updated_at END AS updated_at FROM posts WHERE status='published' ORDER BY published_at DESC`),
    q<{ slug: string; updated_at: string }>(`SELECT slug, updated_at FROM pages`),
  ]);
  const u = (loc: string, mod?: string) => `<url><loc>${SITE.url}${loc}</loc>${mod ? `<lastmod>${new Date(mod).toISOString()}</lastmod>` : ''}</url>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${u('/')}${u('/archive')}${u('/briefs')}${SECTIONS.map(s => u(`/s/${s.slug}`)).join('')}${posts.map(p => u(`/a/${p.slug}`, p.updated_at)).join('')}${pages.map(p => u(`/p/${p.slug}`, p.updated_at)).join('')}</urlset>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
