import 'server-only';
import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

declare global { var __trogonPool: pg.Pool | undefined; }

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const onVercel = !!process.env.VERCEL;
export const pool: pg.Pool = globalThis.__trogonPool ?? new pg.Pool({
  connectionString: url,
  // Serverless: few connections per instance (Neon's pooled URL handles the rest).
  max: Number(process.env.DB_POOL_SIZE || (onVercel ? 3 : 10)),
  idleTimeoutMillis: onVercel ? 5_000 : 30_000,
  ssl: url && /sslmode=require|neon\.tech/.test(url) ? { rejectUnauthorized: false } : undefined,
});
if (!globalThis.__trogonPool) {
  globalThis.__trogonPool = pool;
  if (onVercel) attachDatabasePool(pool); // closes idle connections before the function is suspended
}

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool.query(text, params as any[]);
  return r.rows as T[];
}
export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK'); throw e; }
  finally { c.release(); }
}
