import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { previewSubstack, importOnePost, importSubscribers, finishImport } from '@/lib/substack';

export const maxDuration = 300;
// Upload → preview. Then the browser calls this once per post ("post"), once for "subscribers", then "finish",
// so every request stays well inside serverless time limits.
export async function POST(req: Request) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
      const f = (await req.formData()).get('file');
      if (!(f instanceof File) || !/\.zip$/i.test(f.name)) return NextResponse.json({ error: 'Choose the .zip file Substack emailed you.' }, { status: 400 });
      return NextResponse.json(await previewSubstack(Buffer.from(await f.arrayBuffer())));
    }
    const b = await req.json();
    if (b.action === 'post') return NextResponse.json(await importOnePost({ token: b.token, id: String(b.id), section: String(b.section || ''), media: !!b.media }));
    if (b.action === 'subscribers') return NextResponse.json(await importSubscribers(b.token));
    if (b.action === 'finish') { await finishImport(b.token); return NextResponse.json({ ok: true }); }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e: any) {
    console.error('[import]', e);
    return NextResponse.json({ error: e.message || 'Import failed' }, { status: 422 });
  }
}
