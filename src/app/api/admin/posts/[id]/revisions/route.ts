import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { q, one } from '@/lib/db';
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const id = Number((await params).id);
  const rev = new URL(req.url).searchParams.get('id');
  if (rev) {
    // Keep the current text before restoring, so a restore can be undone.
    await q(`INSERT INTO revisions (post_id, title, subtitle, content_json, content_html, reason) SELECT id, title, subtitle, content_json, content_html, 'restore' FROM posts WHERE id=$1`, [id]);
    return NextResponse.json({ revision: await one(`SELECT * FROM revisions WHERE id=$1 AND post_id=$2`, [Number(rev), id]) });
  }
  const revisions = await q(`SELECT id, title, subtitle, reason, created_at,
    coalesce(array_length(regexp_split_to_array(trim(regexp_replace(content_html, '<[^>]+>', ' ', 'g')), '\\s+'), 1), 0) AS words
    FROM revisions WHERE post_id=$1 ORDER BY created_at DESC LIMIT 60`, [id]);
  return NextResponse.json({ revisions });
}
