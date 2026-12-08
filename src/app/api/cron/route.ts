import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { runJobs } from '@/lib/newsletter';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Publishes due scheduled posts and sends pending newsletters/push notifications.
 * Called every 10 minutes by .github/workflows/cron.yml and daily by Vercel Cron.
 * Both send:  Authorization: Bearer <CRON_SECRET>
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!secret || got.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(secret))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const result = await runJobs();
  // Housekeeping: forget expired sessions/links and abandoned import uploads.
  await q(`DELETE FROM sessions WHERE expires_at < now()`);
  await q(`DELETE FROM login_tokens WHERE expires_at < now() - interval '1 day'`);
  await q(`DELETE FROM import_uploads WHERE created_at < now() - interval '1 day'`);
  return NextResponse.json({ ok: true, ...result });
}
