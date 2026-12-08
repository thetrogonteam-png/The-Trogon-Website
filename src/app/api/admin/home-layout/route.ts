import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { saveDraft, publishDraft, discardDraft, restoreVersion, layoutVersions, draftLayout } from '@/lib/homeStore';

export async function GET() {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ versions: await layoutVersions() });
}
/** Autosave the draft layout. */
export async function PUT(req: Request) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Signed out. Sign in again, then retry.' }, { status: 401 });
  try { return NextResponse.json({ updated_at: await saveDraft((await req.json()).layout) }); }
  catch (e: any) { return NextResponse.json({ error: e.message || 'Could not save' }, { status: 400 }); }
}
/** publish | discard | restore */
export async function POST(req: Request) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const b = await req.json();
  if (b.action === 'publish') return NextResponse.json({ ok: await publishDraft() });
  if (b.action === 'discard') { await discardDraft(); return NextResponse.json({ layout: (await draftLayout()).layout }); }
  if (b.action === 'restore') { const ok = await restoreVersion(Number(b.id)); return NextResponse.json({ ok, layout: (await draftLayout()).layout }); }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
