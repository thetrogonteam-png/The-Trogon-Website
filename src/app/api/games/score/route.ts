import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { allow } from '@/lib/ratelimit';

// Each game: its levels and the highest score that's believable.
const GAMES: Record<string, { levels: string[]; max: number }> = {
  'flapping-trogon': { levels: ['jerusalem', 'cairo', 'dubai', 'tehran'], max: 5000 },
  'siege-stack': { levels: ['standard', 'endless'], max: 50_000_000 },
  'oil-run': { levels: ['med', 'red', 'hormuz'], max: 5000 },
  // points per board, and the best winning time in tenths of a second ("-time", lower is better). "-m" boards are the phone sizes.
  minesweeper: { levels: ['iraq', 'hormuz', 'syria', 'hormuz-m', 'syria-m'].flatMap(l => [l, `${l}-time`]), max: 200_000 },
};
/** Saves a finished game; keeps each account's best score per game and level. */
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: 'Sign in to save scores' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const level = String(b.level); const score = Math.floor(Number(b.score));
  const G = GAMES[String(b.game)];
  const lower = level.endsWith('-time');
  if (!G || !G.levels.includes(level) || !Number.isFinite(score) || score < (lower ? 10 : 0) || score > G.max) return NextResponse.json({ error: 'Bad score' }, { status: 400 });
  if (!allow(`score:${u.id}`, 20, 60_000)) return NextResponse.json({ error: 'Slow down' }, { status: 429 });
  const r = await one<{ best: number }>(`INSERT INTO game_scores (user_id, game, level, best, plays) VALUES ($1,$2,$3,$4,1)
    ON CONFLICT (user_id, game, level) DO UPDATE SET best=${lower ? 'LEAST' : 'GREATEST'}(game_scores.best, EXCLUDED.best), plays=game_scores.plays+1, updated_at=now() RETURNING best`, [u.id, b.game, level, score]);
  return NextResponse.json({ best: r!.best });
}
export async function GET(req: Request) {
  const u = await currentUser(); if (!u) return NextResponse.json({ best: {} });
  const game = new URL(req.url).searchParams.get('game') || 'flapping-trogon';
  const rows = await q<{ level: string; best: number }>(`SELECT level, best FROM game_scores WHERE user_id=$1 AND game=$2`, [u.id, game]);
  return NextResponse.json({ best: Object.fromEntries(rows.map(r => [r.level, r.best])) });
}
