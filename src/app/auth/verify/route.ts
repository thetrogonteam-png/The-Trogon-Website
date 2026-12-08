import { NextResponse } from 'next/server';
import { consumeLoginToken, createSession, safeNext } from '@/lib/auth';
import { one } from '@/lib/db';
import { SITE } from '@/lib/config';

// Magic sign-in links land here. Email scanners sometimes "click" links; tokens are single-use, so a
// scanner could burn one. We therefore show a confirm button (GET) and only sign in on POST.
export async function GET(req: Request) {
  const t = new URL(req.url).searchParams.get('t') || '';
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · The Trogon</title>
<body style="font-family:Arial,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#fff;color:#111">
<form method="post" style="text-align:center;max-width:360px;padding:20px"><img src="/brand/logo.png" alt="The Trogon" style="width:220px"><h1 style="font:700 24px Georgia,serif">One more click</h1>
<p style="color:#555">Confirm to finish signing in.</p><input type="hidden" name="t" value="${t.replace(/[^\w-]/g, '')}">
<button style="background:#0e6462;color:#fff;border:0;padding:14px 28px;font:600 16px Arial;cursor:pointer">Continue to The Trogon</button></form>
</body>`;
  return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
export async function POST(req: Request) {
  const fd = await req.formData();
  const tok = await consumeLoginToken(String(fd.get('t') || ''), 'login');
  if (!tok) return NextResponse.redirect(`${SITE.url}/login?e=link`, 303);
  const u = await one<{ id: number; role: string; banned: boolean }>(`SELECT id, role, banned FROM users WHERE email=$1`, [tok.email]);
  if (!u || u.banned) return NextResponse.redirect(`${SITE.url}/login?e=link`, 303);
  await createSession(u.id, { verified: true });
  const next = safeNext(tok.next_path, u.role === 'admin' ? '/admin' : '/');
  return NextResponse.redirect(`${SITE.url}${next}`, 303);
}
