import 'server-only';
import pg from 'pg';

declare global { var __trogonPool: pg.Pool | undefined; }

const url = process.env.DATABASE_URL;
export const pool: pg.Pool = globalThis.__trogonPool ?? new pg.Pool({
  connectionString: url,
  max: Number(process.env.DB_POOL_SIZE || 10),
  ssl: url && /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined,
});
if (process.env.NODE_ENV !== 'production') globalThis.__trogonPool = pool;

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
