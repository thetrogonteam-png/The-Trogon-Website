import { NextResponse, after } from 'next/server';
import { EFFECTIVE_DATE, isBackdated, parseDisplayDate, todayEastern } from '@/lib/postDate';
import { adminOrNull } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { invalidateFree } from '@/lib/posts';
import { runJobs } from '@/lib/newsletter';

export const maxDuration = 300;
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = Number((await params).id);
  const b = await req.json();
  const p = await one<{ title: string; status: string; content_html: string; social_image: string | null; cover_image: string | null; issue_number: number | null; posted_at: string | null }>(`SELECT title, status, content_html, social_image, cover_image, issue_number, posted_at FROM posts WHERE id=$1`, [id]);
  if (!p) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
  if (!p.title.trim()) return NextResponse.json({ error: 'Add a headline before publishing.' }, { status: 400 });
  if (!/<img\s/.test(p.content_html)) return NextResponse.json({ error: 'Add the lead picture (the first picture in the article) before publishing.' }, { status: 400 });
  if (!p.issue_number) return NextResponse.json({ error: 'Add the issue number before publishing.' }, { status: 400 });
  if (!p.social_image) return NextResponse.json({ error: 'Add a preview image before publishing.' }, { status: 400 });
  if (!p.content_html.replace(/<[^>]+>/g, '').trim() && !/<(img|div)/.test(p.content_html)) return NextResponse.json({ error: 'The article is empty.' }, { status: 400 });
  // The publish window decides the date: an earlier date ("Publish with an earlier date"), or none.
  const chosen = b.mode === 'schedule' ? null : parseDisplayDate(b.display_date);
  await q(`UPDATE posts SET display_date=$2 WHERE id=$1`, [id, chosen && chosen < todayEastern() ? chosen : null]);
  const dd = (await one<{ d: string | null }>(`SELECT to_char(display_date,'YYYY-MM-DD') AS d FROM posts WHERE id=$1`, [id]))?.d ?? null;
  const quiet = isBackdated(dd) || !!p.posted_at; // backdated articles, and anything that has already gone live once, never email or push
  await q(`UPDATE posts SET send_email=$2, send_push=$3 WHERE id=$1`, [id, !!b.send_email && !quiet, !!b.send_push && !quiet]);
  let row;
  if (b.mode === 'schedule') {
    const at = new Date(b.scheduled_at);
    if (isNaN(at.getTime()) || at.getTime() < Date.now() + 30_000) return NextResponse.json({ error: 'Pick a time in the future.' }, { status: 400 });
    row = await one(`UPDATE posts SET status='scheduled', scheduled_at=$2, updated_at=now() WHERE id=$1 RETURNING status, slug`, [id, at]);
  } else {
    // first time live + email ticked: queue the email (once). Already-live or backdated articles are never queued.
    row = await one(`UPDATE posts SET email_queued_at=CASE WHEN posted_at IS NULL AND send_email AND email_sent_at IS NULL THEN now() ELSE email_queued_at END,
      status='published', posted_at=COALESCE(posted_at, now()), published_at=${EFFECTIVE_DATE.replace(/posted_at/g, 'COALESCE(posted_at, now())')}, scheduled_at=NULL, updated_at=now() WHERE id=$1 RETURNING status, slug`, [id]);
    await q(`INSERT INTO revisions (post_id, title, subtitle, content_json, content_html, reason) SELECT id, title, subtitle, content_json, content_html, 'published' FROM posts WHERE id=$1`, [id]);
    invalidateFree();
    after(() => runJobs().catch(e => console.error('[publish] jobs', e))); // sends email/push after responding
  }
  return NextResponse.json(row);
}
