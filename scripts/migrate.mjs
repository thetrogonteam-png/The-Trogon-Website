// Runs SQL migrations in /migrations, creates the editor account, and seeds default pages.
// Safe to run on every start.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import { DEFAULT_PAGES } from './default-pages.mjs';

// Migrations need a direct (non-pooled) connection; Neon's Vercel integration provides DATABASE_URL_UNPOOLED.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.error('\n[migrate] No database connected.\n' +
    'On Vercel: open your project → Storage → Create Database → Neon → Connect it to this project (all environments),\n' +
    'then Deployments → ⋯ → Redeploy. Neon adds DATABASE_URL for you.\n');
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: /sslmode=require|neon\.tech/.test(url) ? { rejectUnauthorized: false } : undefined });
await client.connect();
try {
  await client.query('SELECT pg_advisory_lock(424242)');
  await client.query(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, run_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const dir = path.join(process.cwd(), 'migrations');
  const done = new Set((await client.query('SELECT name FROM _migrations')).rows.map(r => r.name));
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    console.log(`[migrate] running ${file}`);
    await client.query('BEGIN');
    try {
      await client.query(fs.readFileSync(path.join(dir, file), 'utf8'));
      await client.query('INSERT INTO _migrations(name) VALUES ($1)', [file]);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; }
  }

  // Editor account (only you can publish)
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const hasAdmin = (await client.query(`SELECT 1 FROM users WHERE role='admin' LIMIT 1`)).rowCount;
  if (!hasAdmin) {
    if (!email || !password) {
      console.warn('[migrate] No editor account yet. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart.');
    } else {
      const hash = await bcrypt.hash(password, 12);
      await client.query(
        `INSERT INTO users (email, name, password_hash, role, plan, unsubscribe_token, email_verified_at, source)
         VALUES ($1, 'Editor', $2, 'admin', 'comp', $3, now(), 'admin')
         ON CONFLICT (email) DO UPDATE SET role='admin', password_hash=EXCLUDED.password_hash`,
        [email, hash, crypto.randomBytes(18).toString('base64url')],
      );
      console.log(`[migrate] editor account created for ${email}`);
    }
  }

  for (const p of DEFAULT_PAGES) {
    await client.query(
      `INSERT INTO pages (slug, title, content_html, in_footer, sort) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (slug) DO NOTHING`,
      [p.slug, p.title, p.html, p.inFooter ?? true, p.sort],
    );
  }
  console.log('[migrate] done');
} finally {
  await client.query('SELECT pg_advisory_unlock(424242)').catch(() => {});
  await client.end();
}
