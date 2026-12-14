import { notFound } from 'next/navigation';
import { one, q } from '@/lib/db';
import { SECTIONS, SITE } from '@/lib/config';
import { getSettings } from '@/lib/settings';
import { emailConfigured } from '@/lib/email';
import { PostEditor, type EditorPost, type Audience } from '@/components/editor/PostEditor';

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [post, counts, s] = await Promise.all([
    one<EditorPost>(`SELECT id, slug, title, subtitle, section, content_json, content_html, cover_image, cover_caption, status, published_at, scheduled_at, updated_at, pinned,
      seo_title, seo_description, social_image, send_email, send_push, email_sent_at, push_sent_at, paid_only, source, to_char(display_date,'YYYY-MM-DD') AS display_date, extra_sections, cover_credit, issue_number FROM posts WHERE id=$1`, [id]),
    // everyone an article email can go to, grouped so the editor can work out the total for the chosen sections
    q<Audience[number]>(`SELECT email_pref='all' AS everything, (password_hash IS NOT NULL) AS account,
        CASE WHEN email_pref='all' THEN '{}'::text[] ELSE (SELECT array_agg(DISTINCT f.section ORDER BY f.section) FROM follows f WHERE f.user_id=u.id) END AS secs, count(*)::int AS n
      FROM users u WHERE NOT banned AND (email_pref='all' OR (email_pref='following' AND EXISTS (SELECT 1 FROM follows f WHERE f.user_id=u.id)))
      GROUP BY 1,2,3`),
    getSettings(),
  ]);
  if (!post) notFound();
  const json = JSON.parse(JSON.stringify(post)); // plain object (dates → strings)
  return <PostEditor post={json} sections={SECTIONS.map(s => ({ slug: s.slug, name: s.name }))} audience={counts}
    paidEnabled={s.paidPlansEnabled} emailReady={emailConfigured()} siteUrl={SITE.url} />;
}
