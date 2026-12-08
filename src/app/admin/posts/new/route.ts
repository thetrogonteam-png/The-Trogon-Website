import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { adminOrNull } from '@/lib/auth';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';
// Creates an empty draft and opens it in the editor. Redirects stay on whatever address you're using.
export async function GET(req: Request) {
  if (!(await adminOrNull())) return NextResponse.redirect(new URL('/login?next=/admin', req.url));
  const r = await one<{ id: number }>(`INSERT INTO posts (slug, send_email, send_push) VALUES ($1, true, true) RETURNING id`, ['draft-' + crypto.randomBytes(5).toString('hex')]);
  return NextResponse.redirect(new URL(`/admin/posts/${r!.id}`, req.url));
}
