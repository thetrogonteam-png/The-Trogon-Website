import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { saveImage, saveFile, IMAGE_TYPES, prettyBytes } from '@/lib/uploads';

export async function POST(req: Request) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const f = (await req.formData()).get('file');
  if (!(f instanceof File)) return NextResponse.json({ error: 'No file' }, { status: 400 });
  if (f.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'Files must be under 25 MB.' }, { status: 413 });
  const buf = Buffer.from(await f.arrayBuffer());
  try {
    if (IMAGE_TYPES.includes(f.type)) return NextResponse.json(await saveImage(buf, f.name));
    if (f.type === 'application/pdf' && buf.subarray(0, 5).toString() === '%PDF-') {
      const r = await saveFile(buf, f.name, 'application/pdf');
      return NextResponse.json({ url: r.url, name: f.name.replace(/\.pdf$/i, ''), size: `${prettyBytes(r.bytes)} · PDF` });
    }
    return NextResponse.json({ error: 'Upload an image (JPG, PNG, WebP, GIF) or a PDF.' }, { status: 415 });
  } catch (e: any) {
    console.error('[upload]', e);
    return NextResponse.json({ error: /storage isn’t set up/.test(e?.message) ? e.message : 'That file could not be processed.' }, { status: 422 });
  }
}
