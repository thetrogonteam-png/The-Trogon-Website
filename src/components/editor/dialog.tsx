'use client';
import { useEffect, useRef, useState } from 'react';

type Req = { title: string; label: string; value?: string; multiline?: boolean; help?: string; confirm?: string; resolve: (v: string | null) => void };
let push: ((r: Req) => void) | null = null;

/** Promise-based text prompt rendered inside the editor (instead of window.prompt). */
export function ask(opts: Omit<Req, 'resolve'>): Promise<string | null> {
  return new Promise(resolve => { if (push) push({ ...opts, resolve }); else resolve(window.prompt(opts.label, opts.value) ?? null); });
}

export function DialogHost() {
  const [req, setReq] = useState<Req | null>(null);
  const [val, setVal] = useState('');
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => { push = r => { setReq(r); setVal(r.value || ''); }; return () => { push = null; }; }, []);
  useEffect(() => { if (req) setTimeout(() => ref.current?.focus(), 20); }, [req]);
  if (!req) return null;
  const done = (v: string | null) => { req.resolve(v); setReq(null); };
  return (
    <div className="modal-bg" onMouseDown={e => e.target === e.currentTarget && done(null)}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="dlg-t" onSubmit={e => { e.preventDefault(); done(val.trim()); }} onKeyDown={e => e.key === 'Escape' && done(null)}>
        <h2 id="dlg-t">{req.title}</h2>
        <label className="lbl" htmlFor="dlg-v" style={{ marginTop: 14 }}>{req.label}</label>
        {req.multiline
          ? <textarea id="dlg-v" ref={ref} className="field" rows={4} value={val} onChange={e => setVal(e.target.value)} />
          : <input id="dlg-v" ref={ref} className="field" value={val} onChange={e => setVal(e.target.value)} />}
        {req.help && <p className="help">{req.help}</p>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18 }}>
          <button type="button" className="abtn" onClick={() => done(null)}>Cancel</button>
          <button className="abtn primary">{req.confirm || 'OK'}</button>
        </div>
      </form>
    </div>
  );
}

/** Shrinks big photos in the browser before upload (keeps uploads fast and under hosting size limits). */
async function shrink(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const max = 2400, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 3.5e6) return file;
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.88));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

/** Uploads a file to the server; returns its URL (and size info for PDFs). */
export async function upload(input: File): Promise<{ url: string; name?: string; size?: string; width?: number; height?: number }> {
  const file = await shrink(input);
  if (file.size > 4.4e6) throw new Error(`“${input.name}” is ${(file.size / 1e6).toFixed(1)} MB. Files must be under 4.5 MB. For a big PDF, compress it first (e.g. ilovepdf.com) and try again.`);
  const fd = new FormData(); fd.append('file', file);
  const r = await fetch('/api/admin/upload', { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (r.status === 413) throw new Error('That file is too large for the server. Files must be under 4.5 MB.');
  if (!r.ok) throw new Error(j.error || 'Upload failed');
  return j;
}
export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise(resolve => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.onchange = () => resolve([...(i.files || [])]); i.click();
  });
}
