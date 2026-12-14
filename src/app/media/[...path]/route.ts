import fs from 'node:fs/promises';
import path from 'node:path';
import { UPLOAD_DIR } from '@/lib/uploads';
import { one } from '@/lib/db';
import { usingDatabase } from '@/lib/storage';

const TYPES: Record<string, string> = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.pdf': 'application/pdf', '.avif': 'image/avif' };
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (usingDatabase()) {
    const f = await one<{ content_type: string; body: Buffer }>(`SELECT content_type, body FROM media_files WHERE key=$1`, [parts.join('/')]);
    if (!f) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(f.body), { headers: {
      'Content-Type': f.content_type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': String(f.body.length),
      ...(f.content_type === 'application/pdf' ? { 'Content-Disposition': 'inline' } : {}), 'X-Content-Type-Options': 'nosniff',
    } });
  }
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
