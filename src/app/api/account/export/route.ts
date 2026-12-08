import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { q } from '@/lib/db';
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const [saved, history, follows, comments] = await Promise.all([
    q(`SELECT p.title, p.slug, s.created_at FROM saves s JOIN posts p ON p.id=s.post_id WHERE s.user_id=$1`, [u.id]),
    q(`SELECT p.title, p.slug, h.read_at FROM reading_history h JOIN posts p ON p.id=h.post_id WHERE h.user_id=$1`, [u.id]),
    q(`SELECT section, created_at FROM follows WHERE user_id=$1`, [u.id]),
    q(`SELECT c.body, c.created_at, p.slug FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.user_id=$1 AND c.deleted_at IS NULL`, [u.id]),
  ]);
  const data = { account: { email: u.email, name: u.name, email_pref: u.email_pref, created_at: u.created_at }, saved, history, follows, comments };
  return new NextResponse(JSON.stringify(data, null, 2), { headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="the-trogon-my-data.json"' } });
}
