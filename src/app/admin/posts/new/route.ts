import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { adminOrNull } from '@/lib/auth';
import { one } from '@/lib/db';
import { TEMPLATE_HTML, TEMPLATE_JSON } from '@/lib/template';

export const dynamic = 'force-dynamic';
// Creates a draft from The Trogon's template and opens it in the editor. Redirects stay on whatever address you're using.
export async function GET(req: Request) {
  if (!(await adminOrNull())) return NextResponse.redirect(new URL('/login?next=/admin', req.url));
  const r = await one<{ id: number }>(`INSERT INTO posts (slug, send_email, send_push, content_json, content_html, issue_number) VALUES ($1, true, true, $2, $3, (SELECT COALESCE(max(issue_number), 0) + 1 FROM posts WHERE status <> 'draft')) RETURNING id`, ['draft-' + crypto.randomBytes(5).toString('hex'), TEMPLATE_JSON, TEMPLATE_HTML]);
  return NextResponse.redirect(new URL(`/admin/posts/${r!.id}`, req.url));
}
