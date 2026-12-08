import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { allow } from '@/lib/ratelimit';

const LEVELS = ['jerusalem', 'dubai', 'tehran'];
/** Saves a finished game; keeps each account's best score per city. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: 'Sign in to save scores' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const level = String(b.level); const score = Math.floor(Number(b.score));
  if (b.game !== 'flappy-trogon' || !LEVELS.includes(level) || !Number.isFinite(score) || score < 0 || score > 5000) return NextResponse.json({ error: 'Bad score' }, { status: 400 });
  if (!allow(`score:${u.id}`, 20, 60_000)) return NextResponse.json({ error: 'Slow down' }, { status: 429 });
  const r = await one<{ best: number }>(`INSERT INTO game_scores (user_id, game, level, best, plays) VALUES ($1,$2,$3,$4,1)
    ON CONFLICT (user_id, game, level) DO UPDATE SET best=GREATEST(game_scores.best, EXCLUDED.best), plays=game_scores.plays+1, updated_at=now() RETURNING best`, [u.id, b.game, level, score]);
  return NextResponse.json({ best: r!.best });
}
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ best: {} });
  const rows = await q<{ level: string; best: number }>(`SELECT level, best FROM game_scores WHERE user_id=$1 AND game='flappy-trogon'`, [u.id]);
  return NextResponse.json({ best: Object.fromEntries(rows.map(r => [r.level, r.best])) });
}
