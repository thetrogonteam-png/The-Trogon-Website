import { NextResponse } from 'next/server';
import { visitorHash, record } from '@/lib/stats';

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor/i;
export async function POST(req: Request) {
  try {
    const ua = req.headers.get('user-agent') || '';
    if (BOT.test(ua)) return new NextResponse(null, { status: 204 });
    const b = await req.json();
    const kind = b.kind === 'read' ? 'read' : 'view';
    const path = typeof b.path === 'string' && b.path.startsWith('/') ? b.path : '/';
    let ref: string | null = null;
    try { const h = new URL(b.ref).hostname.replace(/^www\./, ''); const self = new URL(req.url).hostname.replace(/^www\./, ''); if (h && h !== self) ref = h; } catch {}
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
    await record(kind, path, Number.isInteger(b.postId) ? b.postId : null, ref, visitorHash(ip, ua));
  } catch {}
  return new NextResponse(null, { status: 204 });
}
