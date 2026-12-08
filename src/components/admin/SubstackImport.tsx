'use client';
import { useState } from 'react';
import Link from 'next/link';

type P = { id: string; title: string; date: string; section: string; images: number; pages: number; files: number; words: number; exists: boolean };
type Preview = { token: string; posts: P[]; subscribers: number; unsubscribed: number };
type Result = { imported: number; updated: number; subsAdded: number; mediaDownloaded: number; warnings: string[] };

export function SubstackImport({ sections }: { sections: { slug: string; name: string }[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pv, setPv] = useState<Preview | null>(null);
  const [rows, setRows] = useState<(P & { include: boolean })[]>([]);
  const [subs, setSubs] = useState(true);
  const [media, setMedia] = useState(true);
  const [res, setRes] = useState<Result | null>(null);

  const upload = async (f: File) => {
    setBusy('Reading your export…'); setErr(null); setRes(null);
    const fd = new FormData(); fd.append('file', f);
    const r = await fetch('/api/admin/import-substack', { method: 'POST', body: fd });
    const j = await r.json(); setBusy(null);
    if (!r.ok) return setErr(j.error);
    setPv(j); setRows(j.posts.map((p: P) => ({ ...p, include: true })));
  };
  const call = async (body: object) => {
    const r = await fetch('/api/admin/import-substack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: pv!.token, ...body }) });
    const j = await r.json().catch(() => ({ error: `Server error (${r.status})` }));
    if (!r.ok) throw new Error(j.error);
    return j;
  };
  const run = async () => {
    setErr(null);
    const todo = rows.filter(r => r.include);
    const out: Result = { imported: 0, updated: 0, subsAdded: 0, mediaDownloaded: 0, warnings: [] };
    try {
      for (let i = 0; i < todo.length; i++) {
        setBusy(`Importing post ${i + 1} of ${todo.length}: ${todo[i].title}${media ? ' (copying images and PDFs)' : ''}…`);
        const j = await call({ action: 'post', id: todo[i].id, section: todo[i].section, media });
        if (j.updated) out.updated++; else out.imported++;
        out.mediaDownloaded += j.media; out.warnings.push(...j.warnings);
      }
      if (subs) { setBusy('Adding subscribers…'); out.subsAdded = (await call({ action: 'subscribers' })).added; }
      await call({ action: 'finish' });
      setRes(out); setPv(null);
    } catch (e: any) {
      setErr(`${e.message}. Posts imported so far are saved; you can run the import again to continue.`);
    } finally { setBusy(null); }
  };

  if (res) return (
    <div className="notice">
      <strong>Done.</strong> {res.imported} posts imported{res.updated ? `, ${res.updated} updated` : ''}, {res.subsAdded.toLocaleString()} subscribers added, {res.mediaDownloaded} images/PDFs saved to your server.
      {res.warnings.length > 0 && <details style={{ marginTop: 8 }}><summary>{res.warnings.length} note(s)</summary><ul>{res.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></details>}
      <div style={{ marginTop: 10, display: 'flex', gap: 8 }}><Link className="abtn primary" href="/admin/posts">See posts</Link><Link className="abtn" href="/admin/subscribers?f=substack">See subscribers</Link></div>
    </div>);

  return (<>
    {err && <div className="notice err">{err}</div>}
    {busy && <div className="notice" role="status">{busy}</div>}
    {!pv && !busy && <label className="ed-cover-empty" style={{ display: 'block' }}>
      <input type="file" accept=".zip" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
      Choose your Substack export (.zip)
    </label>}
    {pv && !busy && (<>
      <div className="rows" style={{ overflowX: 'auto', marginBottom: 14 }}>
        <table className="data">
          <thead><tr><th><input type="checkbox" aria-label="Select all" checked={rows.every(r => r.include)} onChange={e => setRows(rs => rs.map(r => ({ ...r, include: e.target.checked })))} /></th><th>Post</th><th>Content</th><th>Section</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.id}>
              <td><input type="checkbox" checked={r.include} aria-label={`Import ${r.title}`} onChange={e => setRows(rs => rs.map((x, k) => k === i ? { ...x, include: e.target.checked } : x))} /></td>
              <td><strong>{r.title}</strong><div className="help" style={{ margin: 0 }}>{new Date(r.date).toLocaleDateString('en-US', { dateStyle: 'medium' })}{r.exists && ' · already imported (will update)'}</div></td>
              <td className="help" style={{ whiteSpace: 'nowrap' }}>{r.pages ? `${r.pages} page image${r.pages > 1 ? 's' : ''}` : `${r.words.toLocaleString()} words`}{r.images - r.pages > 0 && `, ${r.images - r.pages} photo${r.images - r.pages > 1 ? 's' : ''}`}{r.files ? `, ${r.files} PDF` : ''}</td>
              <td><select className="field" value={r.section} onChange={e => setRows(rs => rs.map((x, k) => k === i ? { ...x, section: e.target.value } : x))}>{sections.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></td>
            </tr>))}</tbody>
        </table>
      </div>
      <label className="check"><input type="checkbox" checked={subs} onChange={e => setSubs(e.target.checked)} /><span>Import {pv.subscribers.toLocaleString()} subscribers{pv.unsubscribed ? ` (${pv.unsubscribed} who turned off emails on Substack stay unsubscribed)` : ''}</span></label>
      <label className="check"><input type="checkbox" checked={media} onChange={e => setMedia(e.target.checked)} /><span>Copy images and PDFs onto your server (recommended, so nothing breaks if you close Substack)</span></label>
      <div style={{ display: 'flex', gap: 8 }}><button className="abtn primary" onClick={run} disabled={!rows.some(r => r.include)}>Import {rows.filter(r => r.include).length} posts</button><button className="abtn" onClick={() => setPv(null)}>Cancel</button></div>
    </>)}
  </>);
}
