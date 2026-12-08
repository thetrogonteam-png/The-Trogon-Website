import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { SITE } from '@/lib/config';
// One-click unsubscribe (RFC 8058) used by Gmail/Apple Mail's "Unsubscribe" button.
export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get('t') || '';
  if (t) await q(`UPDATE users SET email_pref='none' WHERE unsubscribe_token=$1`, [t]);
  return new NextResponse('Unsubscribed', { status: 200 });
}
export async function GET(req: Request) {
  return NextResponse.redirect(`${SITE.url}/unsubscribe?t=${encodeURIComponent(new URL(req.url).searchParams.get('t') || '')}`);
}
