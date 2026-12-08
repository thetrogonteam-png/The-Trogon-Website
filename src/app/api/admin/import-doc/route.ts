import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { importGoogleDoc, importDocx } from '@/lib/docimport';
export async function POST(req: Request) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
      const f = (await req.formData()).get('file');
      if (!(f instanceof File) || !/\.docx$/i.test(f.name)) return NextResponse.json({ error: 'Choose a .docx file.' }, { status: 400 });
      return NextResponse.json(await importDocx(Buffer.from(await f.arrayBuffer())));
    }
    const { url } = await req.json();
    return NextResponse.json(await importGoogleDoc(String(url || '')));
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Import failed' }, { status: 422 });
  }
}
