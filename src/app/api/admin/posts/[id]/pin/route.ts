import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { togglePin } from '@/app/admin/actions';
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminOrNull())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await togglePin(Number((await params).id));
  return NextResponse.json({ ok: true });
}
