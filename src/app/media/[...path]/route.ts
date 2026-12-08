import fs from 'node:fs/promises';
import path from 'node:path';
import { UPLOAD_DIR } from '@/lib/uploads';

const TYPES: Record<string, string> = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.pdf': 'application/pdf', '.avif': 'image/avif' };
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  const abs = path.resolve(UPLOAD_DIR, ...parts);
  if (!abs.startsWith(UPLOAD_DIR + path.sep)) return new Response('Not found', { status: 404 });
  try {
    const buf = await fs.readFile(abs);
    const ext = path.extname(abs).toLowerCase();
    return new Response(new Uint8Array(buf), { headers: {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Length': String(buf.length),
      ...(ext === '.pdf' ? { 'Content-Disposition': 'inline' } : {}),
      'X-Content-Type-Options': 'nosniff',
    } });
  } catch { return new Response('Not found', { status: 404 }); }
}
