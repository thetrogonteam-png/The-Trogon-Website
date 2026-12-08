import 'server-only';
import { q, one } from './db';
import { defaultLayout, sanitizeLayout, type HomeLayout } from './homeLayout';

export async function publishedLayout(): Promise<HomeLayout> {
  const r = await one<{ data: any }>(`SELECT data FROM home_layouts WHERE status='published'`).catch(() => null);
  return sanitizeLayout(r?.data) ?? defaultLayout();
}
/** The draft you edit in the builder. Starts as a copy of the published layout. */
export async function draftLayout(): Promise<{ layout: HomeLayout; updated_at: string | null; differs: boolean }> {
  const [d, p] = await Promise.all([
    one<{ data: any; updated_at: string }>(`SELECT data, updated_at FROM home_layouts WHERE status='draft'`),
    one<{ data: any }>(`SELECT data FROM home_layouts WHERE status='published'`),
  ]);
  const layout = sanitizeLayout(d?.data) ?? sanitizeLayout(p?.data) ?? defaultLayout();
  return { layout, updated_at: d?.updated_at ?? null, differs: !!d && JSON.stringify(d.data) !== JSON.stringify(p?.data ?? null) };
}
export async function saveDraft(layout: HomeLayout) {
  const clean = sanitizeLayout(layout); if (!clean) throw new Error('Invalid layout');
  const r = await one<{ updated_at: string }>(`INSERT INTO home_layouts (data, status) VALUES ($1,'draft')
    ON CONFLICT (status) WHERE status IN ('draft','published') DO UPDATE SET data=EXCLUDED.data, updated_at=now() RETURNING updated_at`, [JSON.stringify(clean)]);
  return r!.updated_at;
}
export async function publishDraft() {
  const d = await one<{ data: any }>(`SELECT data FROM home_layouts WHERE status='draft'`);
  if (!d) return false;
  await q(`UPDATE home_layouts SET status='archived' WHERE status='published'`);
  await q(`INSERT INTO home_layouts (data, status, published_at) VALUES ($1,'published', now())`, [JSON.stringify(d.data)]);
  await q(`DELETE FROM home_layouts WHERE status='draft'`);
  // keep the last 30 versions
  await q(`DELETE FROM home_layouts WHERE status='archived' AND id NOT IN (SELECT id FROM home_layouts WHERE status='archived' ORDER BY published_at DESC NULLS LAST LIMIT 30)`);
  return true;
}
export async function discardDraft() { await q(`DELETE FROM home_layouts WHERE status='draft'`); }
export const layoutVersions = () => q<{ id: number; status: string; published_at: string; rows: number }>(
  `SELECT id, status, published_at, jsonb_array_length(data->'rows') AS rows FROM home_layouts WHERE status IN ('published','archived') ORDER BY published_at DESC NULLS LAST LIMIT 30`);
export async function restoreVersion(id: number) {
  const v = await one<{ data: any }>(`SELECT data FROM home_layouts WHERE id=$1 AND status IN ('published','archived')`, [id]);
  if (!v) return false;
  await saveDraft(sanitizeLayout(v.data)!);
  return true;
}
