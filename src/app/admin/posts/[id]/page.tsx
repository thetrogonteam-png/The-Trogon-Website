import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { SECTIONS, SITE } from '@/lib/config';
import { getSettings } from '@/lib/settings';
import { emailConfigured } from '@/lib/email';
import { PostEditor, type EditorPost } from '@/components/editor/PostEditor';

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [post, counts, s] = await Promise.all([
    one<EditorPost>(`SELECT id, slug, title, subtitle, section, content_json, content_html, cover_image, cover_caption, status, published_at, scheduled_at, updated_at, pinned,
      seo_title, seo_description, social_image, send_email, send_push, email_sent_at, push_sent_at, paid_only, source, to_char(display_date,'YYYY-MM-DD') AS display_date, extra_sections, cover_credit, issue_number FROM posts WHERE id=$1`, [id]),
    one<{ emails: number; pushes: number }>(`SELECT (SELECT count(*)::int FROM users WHERE NOT banned AND email_pref='all') emails, (SELECT count(*)::int FROM push_subscriptions) pushes`),
    getSettings(),
  ]);
  if (!post) notFound();
  const json = JSON.parse(JSON.stringify(post)); // plain object (dates → strings)
  return <PostEditor post={json} sections={SECTIONS.map(s => ({ slug: s.slug, name: s.name }))} emailCount={counts!.emails} pushCount={counts!.pushes}
    paidEnabled={s.paidPlansEnabled} emailReady={emailConfigured()} siteUrl={SITE.url} />;
}
