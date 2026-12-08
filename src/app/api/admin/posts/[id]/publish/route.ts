import { NextResponse, after } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { invalidateFree } from '@/lib/posts';
import { runJobs } from '@/lib/newsletter';

export const maxDuration = 300;
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = Number((await params).id);
  const b = await req.json();
  const p = await one<{ title: string; status: string; content_html: string }>(`SELECT title, status, content_html FROM posts WHERE id=$1`, [id]);
  if (!p) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
  if (!p.title.trim()) return NextResponse.json({ error: 'Add a headline before publishing.' }, { status: 400 });
  if (!p.content_html.replace(/<[^>]+>/g, '').trim() && !/<(img|div)/.test(p.content_html)) return NextResponse.json({ error: 'The article is empty.' }, { status: 400 });
  await q(`UPDATE posts SET send_email=$2, send_push=$3 WHERE id=$1`, [id, !!b.send_email, !!b.send_push]);
  let row;
  if (b.mode === 'schedule') {
    const at = new Date(b.scheduled_at);
    if (isNaN(at.getTime()) || at.getTime() < Date.now() + 30_000) return NextResponse.json({ error: 'Pick a time in the future.' }, { status: 400 });
    row = await one(`UPDATE posts SET status='scheduled', scheduled_at=$2, updated_at=now() WHERE id=$1 RETURNING status, slug`, [id, at]);
  } else {
    row = await one(`UPDATE posts SET status='published', published_at=COALESCE(published_at, now()), scheduled_at=NULL, updated_at=now() WHERE id=$1 RETURNING status, slug`, [id]);
    await q(`INSERT INTO revisions (post_id, title, subtitle, content_json, content_html, reason) SELECT id, title, subtitle, content_json, content_html, 'published' FROM posts WHERE id=$1`, [id]);
    invalidateFree();
    after(() => runJobs().catch(e => console.error('[publish] jobs', e))); // sends email/push after responding
  }
  return NextResponse.json(row);
}
