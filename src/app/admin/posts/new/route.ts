import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { adminOrNull } from '@/lib/auth';
import { one } from '@/lib/db';
import { SITE } from '@/lib/config';
export async function GET() {
  if (!(await adminOrNull())) return NextResponse.redirect(`${SITE.url}/login?next=/admin`);
  const r = await one<{ id: number }>(`INSERT INTO posts (slug, send_email, send_push) VALUES ($1, true, true) RETURNING id`, ['draft-' + crypto.randomBytes(5).toString('hex')]);
  return NextResponse.redirect(`${SITE.url}/admin/posts/${r!.id}`);
}
