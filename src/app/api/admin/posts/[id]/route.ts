import { NextResponse } from 'next/server';
import { EFFECTIVE_DATE, parseDisplayDate } from '@/lib/postDate';
import { adminOrNull } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { cleanHtml } from '@/lib/render';
import { slugify } from '@/lib/util';
import { sectionBySlug } from '@/lib/config';
import { invalidateFree } from '@/lib/posts';
import { isOwnMedia } from '@/lib/storage';

async function uniqueSlug(base: string, id: number) {
  let s = base, n = 2;
  while (await one(`SELECT 1 FROM posts WHERE slug=$1 AND id<>$2`, [s, id])) s = `${base}-${n++}`;
  return s;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Signed out. Sign in again in another tab, then save.' }, { status: 401 });
  const id = Number((await params).id);
  const b = await req.json();
  const cur = await one<{ slug: string; status: string; title: string; subtitle: string; content_html: string; content_json: any }>(`SELECT slug, status, title, subtitle, content_html, content_json FROM posts WHERE id=$1`, [id]);
  if (!cur) return NextResponse.json({ error: 'This post was deleted.' }, { status: 404 });
  const title = String(b.title ?? '').trim().slice(0, 300);
  const html = cleanHtml(String(b.content_html ?? ''));
  // Web address: explicit value wins; drafts follow the headline; published posts keep theirs.
  let slug = cur.slug;
  const wanted = String(b.slug || '').trim();
  if (wanted) slug = await uniqueSlug(slugify(wanted), id);
  else if (cur.status !== 'published' && title) slug = await uniqueSlug(slugify(title), id);
  const section = sectionBySlug(b.section) ? b.section : 'israel';
  const str = (v: unknown, n = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const img = (v: unknown) => (typeof v === 'string' && (isOwnMedia(v) || /^https:\/\//.test(v)) ? v : null);

  const row = await one<{ updated_at: string; slug: string }>(`UPDATE posts SET title=$2, subtitle=$3, section=$4, slug=$5, content_json=$6, content_html=$7,
    cover_image=$8, cover_caption=$9, seo_title=$10, seo_description=$11, social_image=$12,
    -- once an article has gone live, saving edits never changes whether it gets emailed (so an edit can't switch emailing on)
    send_email=CASE WHEN posted_at IS NOT NULL THEN send_email ELSE $13 END, send_push=CASE WHEN posted_at IS NOT NULL THEN send_push ELSE $14 END, paid_only=$15, display_date=$16, extra_sections=$17, cover_credit=$18, issue_number=$19, updated_at=now()
    WHERE id=$1 RETURNING updated_at, slug`,
    [id, title, String(b.subtitle ?? '').trim().slice(0, 500), section, slug, b.content_json ?? null, html,
      img(b.cover_image), str(b.cover_caption), str(b.seo_title, 200), str(b.seo_description, 300), img(b.social_image), !!b.send_email, !!b.send_push, !!b.paid_only, parseDisplayDate(b.display_date),
      Array.isArray(b.extra_sections) ? [...new Set(b.extra_sections.filter((x: unknown) => typeof x === 'string' && sectionBySlug(x) && x !== section))] : [],
      str(b.cover_credit, 200), Number.isInteger(b.issue_number) && b.issue_number > 0 && b.issue_number < 100000 ? b.issue_number : null]);
  // A published post's date follows its display date (or goes back to when it really went live).
  if (cur.status === 'published') { await q(`UPDATE posts SET posted_at=COALESCE(posted_at, published_at) WHERE id=$1`, [id]); await q(`UPDATE posts SET published_at=${EFFECTIVE_DATE} WHERE id=$1 AND posted_at IS NOT NULL`, [id]); invalidateFree(); }

  // Version history: on explicit saves, or every 10 minutes while autosaving.
  const last = await one<{ created_at: string }>(`SELECT created_at FROM revisions WHERE post_id=$1 ORDER BY created_at DESC LIMIT 1`, [id]);
  const changed = cur.content_html !== html || cur.title !== title;
  if (changed && (b.reason === 'manual' || !last || Date.now() - new Date(last.created_at).getTime() > 10 * 60_000)) {
    await q(`INSERT INTO revisions (post_id, title, subtitle, content_json, content_html, reason) VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, cur.title, cur.subtitle, cur.content_json, cur.content_html, b.reason === 'manual' ? 'manual' : 'autosave']);
    await q(`DELETE FROM revisions WHERE post_id=$1 AND id NOT IN (SELECT id FROM revisions WHERE post_id=$1 ORDER BY created_at DESC LIMIT 60)`, [id]);
  }
  if (cur.status === 'published') invalidateFree();
  return NextResponse.json(row);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await q(`DELETE FROM posts WHERE id=$1`, [Number((await params).id)]);
  invalidateFree();
  return NextResponse.json({ ok: true });
}
