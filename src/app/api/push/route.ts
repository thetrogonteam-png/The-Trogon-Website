import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentUser } from '@/lib/auth';

export async function POST(req: Request) {
  const s = await req.json().catch(() => null);
  if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth || !/^https:\/\//.test(s.endpoint)) return NextResponse.json({ error: 'bad subscription' }, { status: 400 });
  const u = await currentUser();
  await q(`INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES ($1,$2,$3,$4)
    ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id, p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`, [u?.id ?? null, s.endpoint, s.keys.p256dh, s.keys.auth]);
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: Request) {
  const s = await req.json().catch(() => null);
  if (s?.endpoint) await q(`DELETE FROM push_subscriptions WHERE endpoint=$1`, [s.endpoint]);
  return NextResponse.json({ ok: true });
}
