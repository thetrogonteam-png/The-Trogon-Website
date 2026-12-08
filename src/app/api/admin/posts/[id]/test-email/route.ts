import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { sendPostEmail } from '@/lib/newsletter';
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await adminOrNull(); if (!a) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try { await sendPostEmail(Number((await params).id), { testTo: a.email }); return NextResponse.json({ ok: true, to: a.email }); }
  catch (e: any) { return NextResponse.json({ error: e.message || 'Could not send' }, { status: 500 }); }
}
