import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { previewSubstack, runSubstackImport } from '@/lib/substack';

export const maxDuration = 300;
export async function POST(req: Request) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
      const f = (await req.formData()).get('file');
      if (!(f instanceof File) || !/\.zip$/i.test(f.name)) return NextResponse.json({ error: 'Choose the .zip file Substack emailed you.' }, { status: 400 });
      if (f.size > 300 * 1024 * 1024) return NextResponse.json({ error: 'That zip is too large (300 MB max).' }, { status: 413 });
      return NextResponse.json(await previewSubstack(Buffer.from(await f.arrayBuffer())));
    }
    return NextResponse.json(await runSubstackImport(await req.json()));
  } catch (e: any) {
    console.error('[import]', e);
    return NextResponse.json({ error: e.message || 'Import failed' }, { status: 422 });
  }
}
