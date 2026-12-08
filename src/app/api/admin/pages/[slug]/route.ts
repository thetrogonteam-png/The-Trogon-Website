import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { q } from '@/lib/db';
import { cleanHtml } from '@/lib/render';
export async function PUT(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = await req.json();
  await q(`UPDATE pages SET title=$2, content_json=$3, content_html=$4, in_footer=$5, updated_at=now() WHERE slug=$1`,
    [(await params).slug, String(b.title || '').trim() || 'Untitled', b.content_json ?? null, cleanHtml(String(b.content_html || '')), !!b.in_footer]);
  return NextResponse.json({ ok: true });
}
