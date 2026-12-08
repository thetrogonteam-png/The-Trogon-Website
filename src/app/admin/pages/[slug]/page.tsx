import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { PageEditor } from '@/components/editor/PageEditor';
export default async function EditPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await one<{ slug: string; title: string; content_html: string; content_json: any; in_footer: boolean }>(`SELECT slug, title, content_html, content_json, in_footer FROM pages WHERE slug=$1`, [(await params).slug]);
  if (!p) notFound();
  return <PageEditor slug={p.slug} title={p.title} html={p.content_html} json={p.content_json} inFooter={p.in_footer} />;
}
