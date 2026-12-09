import { NextResponse } from 'next/server';
import { adminOrNull } from '@/lib/auth';
import { q } from '@/lib/db';
const cell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
export async function GET() {
  if (!(await adminOrNull())) return new NextResponse('Unauthorized', { status: 401 });
  const rows = await q(`SELECT email, name, created_at, email_pref, plan, source, banned, email_verified_at IS NOT NULL AS confirmed FROM users WHERE role IN ('reader','admin') ORDER BY created_at`);
  const head = ['email', 'name', 'created_at', 'email_pref', 'plan', 'source', 'banned', 'confirmed'];
  const csv = [head.join(','), ...rows.map((r: any) => head.map(h => cell(r[h] instanceof Date ? r[h].toISOString() : r[h])).join(','))].join('\n');
  return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="trogon-subscribers-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
