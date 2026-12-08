import { q } from '@/lib/db';
import { SITE, sectionName } from '@/lib/config';
import { esc, excerpt } from '@/lib/util';
export const dynamic = 'force-dynamic';
export async function GET() {
  const posts = await q<{ slug: string; title: string; subtitle: string; section: string; content_html: string; published_at: string }>(
    `SELECT slug, title, subtitle, section, left(content_html, 4000) content_html, published_at FROM posts WHERE status='published' ORDER BY published_at DESC LIMIT 40`);
  const items = posts.map(p => `<item><title>${esc(p.title)}</title><link>${SITE.url}/a/${p.slug}</link><guid isPermaLink="true">${SITE.url}/a/${p.slug}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate><category>${esc(sectionName(p.section))}</category><description>${esc(p.subtitle || excerpt(p.content_html, 300))}</description></item>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${SITE.name}</title><link>${SITE.url}</link><description>${esc(SITE.description)}</description><language>en</language><atom:link href="${SITE.url}/rss.xml" rel="self" type="application/rss+xml"/><image><url>${SITE.url}/brand/icon-192.png</url><title>${SITE.name}</title><link>${SITE.url}</link></image>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
}
