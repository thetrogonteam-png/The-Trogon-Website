import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { one } from '@/lib/db';
import { briefApiKey } from '@/lib/settings';

/**
 * Your brief script posts here:  POST /api/briefs
 *   Header:  Authorization: Bearer <BRIEF_API_KEY>
 *   Body:    {"title": "Evening Brief", "body": "…the text you post to WhatsApp…", "published_at": "optional ISO date"}
 */
export async function POST(req: Request) {
  const key = await briefApiKey();
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!key || got.length !== key.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const b = await req.json().catch(() => null);
  const body = String(b?.body || b?.text || '').trim();
  if (!body) return NextResponse.json({ error: 'body is required' }, { status: 400 });
  const title = String(b?.title || '').trim() || defaultTitle(body);
  const at = b?.published_at && !isNaN(Date.parse(b.published_at)) ? new Date(b.published_at) : new Date();
  const row = await one<{ id: number }>(`INSERT INTO briefs (title, body, published_at, source) VALUES ($1,$2,$3,'api') RETURNING id`, [title.slice(0, 200), body.slice(0, 20000), at]);
  return NextResponse.json({ ok: true, id: row!.id });
}
function defaultTitle(body: string) {
  const first = body.split('\n').map(l => l.replace(/[*_~]/g, '').trim()).find(Boolean) || '';
  if (first.length > 8 && first.length < 90) return first;
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Jerusalem' }));
  return h < 15 ? 'Morning Brief' : 'Evening Brief';
}
