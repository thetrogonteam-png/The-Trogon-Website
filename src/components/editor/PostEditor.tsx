'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEditor, EditorContent, useEditorState, type Editor } from '@tiptap/react';
import { extensions } from './extensions';
import { DialogHost, ask, upload, pickFiles } from './dialog';

export type EditorPost = {
  id: number; slug: string; title: string; subtitle: string; section: string; content_json: any; content_html: string;
  cover_image: string | null; cover_caption: string | null; status: 'draft' | 'scheduled' | 'published';
  published_at: string | null; scheduled_at: string | null; updated_at: string; pinned: boolean;
  seo_title: string | null; seo_description: string | null; social_image: string | null;
  send_email: boolean; send_push: boolean; email_sent_at: string | null; push_sent_at: string | null; paid_only: boolean; source: string; display_date: string | null; extra_sections: string[]; cover_credit: string | null; issue_number: number | null;
};
type Meta = Pick<EditorPost, 'title' | 'subtitle' | 'section' | 'slug' | 'cover_image' | 'cover_caption' | 'seo_title' | 'seo_description' | 'social_image' | 'send_email' | 'send_push' | 'paid_only' | 'display_date' | 'extra_sections' | 'cover_credit' | 'issue_number'>;
type Props = { post: EditorPost; sections: { slug: string; name: string }[]; emailCount: number; pushCount: number; paidEnabled: boolean; emailReady: boolean; siteUrl: string };
type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

/* ---------- Toolbar ---------- */
function Toolbar({ editor, onImport }: { editor: Editor; onImport: () => void }) {
  const s = useEditorState({ editor, selector: ({ editor: e }) => ({
    b: e.isActive('bold'), i: e.isActive('italic'), u: e.isActive('underline'), st: e.isActive('strike'), a: e.isActive('link'),
    h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), q: e.isActive('blockquote'), pq: e.isActive('pullQuote'),
    ul: e.isActive('bulletList'), ol: e.isActive('orderedList'), undo: e.can().undo(), redo: e.can().redo(),
  }) });
  const c = () => editor.chain().focus();
  const B = ({ on, label, title, run, dis }: { on?: boolean; label: React.ReactNode; title: string; run: () => void; dis?: boolean }) =>
    <button type="button" className={on ? 'on' : ''} title={title} aria-label={title} aria-pressed={on} disabled={dis} onMouseDown={e => e.preventDefault()} onClick={run}>{label}</button>;
  const link = async () => {
    const prev = editor.getAttributes('link').href || '';
    const url = await ask({ title: prev ? 'Edit link' : 'Add link', label: 'Link address', value: prev || 'https://', help: 'Leave empty to remove the link.', confirm: 'Apply' });
    if (url === null) return;
    if (!url || url === 'https://') c().extendMarkRange('link').unsetLink().run();
    else c().extendMarkRange('link').setLink({ href: /^(https?:|mailto:|\/)/.test(url) ? url : `https://${url}` }).run();
  };
  const image = async () => { const [f] = await pickFiles('image/*'); if (!f) return; try { const r = await upload(f); c().insertFigure({ src: r.url }).run(); } catch (e: any) { alert(e.message); } };
  const gallery = async () => { const fs = await pickFiles('image/*', true); if (!fs.length) return; try { const ups = await Promise.all(fs.map(upload)); c().insertGallery({ images: ups.map(u => ({ src: u.url, alt: '' })) }).run(); } catch (e: any) { alert(e.message); } };
  const file = async () => { const [f] = await pickFiles('application/pdf'); if (!f) return; try { const r = await upload(f); c().insertFile({ url: r.url, name: r.name || f.name.replace(/\.pdf$/i, ''), size: r.size || '' }).run(); } catch (e: any) { alert(e.message); } };
  const embed = async () => { const u = await ask({ title: 'Embed', label: 'Paste a link', help: 'YouTube, X (Twitter) posts, Datawrapper or Flourish charts, Google Maps embed links, Vimeo, Spotify. Other links show as a link card.', confirm: 'Embed' }); if (u) c().insertEmbed(u.trim()).run(); };
  const footnote = async () => { const n = await ask({ title: 'Add footnote', label: 'Note text', multiline: true, help: 'Sources and asides. Footnotes are numbered automatically and listed at the end of the article.', confirm: 'Add' }); if (n) c().insertFootnote(n).run(); };
  return (
    <div className="ed-tools" role="toolbar" aria-label="Formatting">
      <B on={s.b} title="Bold (Ctrl+B)" label={<b>B</b>} run={() => c().toggleBold().run()} />
      <B on={s.i} title="Italic (Ctrl+I)" label={<i>I</i>} run={() => c().toggleItalic().run()} />
      <B on={s.u} title="Underline (Ctrl+U)" label={<u>U</u>} run={() => c().toggleUnderline().run()} />
      <B on={s.st} title="Strikethrough" label={<s>S</s>} run={() => c().toggleStrike().run()} />
      <B on={s.a} title="Link (Ctrl+K)" label="Link" run={link} />
      <span className="sep" />
      <B on={s.h2} title="Heading" label="H2" run={() => c().toggleHeading({ level: 2 }).run()} />
      <B on={s.h3} title="Subheading" label="H3" run={() => c().toggleHeading({ level: 3 }).run()} />
      <B on={s.q} title="Quote" label="“ ”" run={() => c().toggleBlockquote().run()} />
      <B on={s.pq} title="Pull quote" label="Pull quote" run={() => c().togglePullQuote().run()} />
      <B on={s.ul} title="Bulleted list" label="• List" run={() => c().toggleBulletList().run()} />
      <B on={s.ol} title="Numbered list" label="1. List" run={() => c().toggleOrderedList().run()} />
      <B title="Divider" label="—" run={() => c().setHorizontalRule().run()} />
      <span className="sep" />
      <B title="Image" label="Image" run={image} />
      <B title="Photo gallery" label="Gallery" run={gallery} />
      <B title="Embed video, post, chart or map" label="Embed" run={embed} />
      <B title="Attach a PDF" label="PDF" run={file} />
      <B title="Footnote" label="Footnote" run={footnote} />
      <span className="sep" />
      <B title="Import from Google Docs or Word" label="Import doc" run={onImport} />
      <B title="Undo" label="↶" run={() => c().undo().run()} dis={!s.undo} />
      <B title="Redo" label="↷" run={() => c().redo().run()} dis={!s.redo} />
    </div>
  );
}

/* ---------- Auto-growing textarea ---------- */
function Grow({ className, value, onChange, placeholder, label }: { className: string; value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  const r = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = r.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; } }, [value]);
  return <textarea ref={r} className={className} rows={1} value={value} placeholder={placeholder} aria-label={label} onChange={e => onChange(e.target.value.replace(/\n/g, ' '))} />;
}

export function PostEditor({ post, sections, emailCount, pushCount, paidEnabled, emailReady, siteUrl }: Props) {
  const router = useRouter();
  const [meta, setMeta] = useState<Meta>({
    title: post.title, subtitle: post.subtitle, section: post.section, slug: post.slug.startsWith('draft-') ? '' : post.slug,
    cover_image: post.cover_image, cover_caption: post.cover_caption, seo_title: post.seo_title, seo_description: post.seo_description,
    social_image: post.social_image, send_email: post.send_email, send_push: post.send_push, paid_only: post.paid_only, display_date: post.display_date, extra_sections: post.extra_sections ?? [], cover_credit: post.cover_credit, issue_number: post.issue_number,
  });
  const [status, setStatus] = useState(post.status);
  const [save, setSave] = useState<SaveState>('saved');
  const [savedAt, setSavedAt] = useState<string>(post.updated_at);
  const [slug, setSlug] = useState(post.slug);
  const [panel, setPanel] = useState<null | 'settings' | 'publish' | 'history'>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<any> | null>(null);
  const metaRef = useRef(meta); metaRef.current = meta;
  const scheduleRef = useRef<() => void>(() => {});

  const editor = useEditor({
    extensions: extensions('Write your article… Paste from Google Docs keeps bold, italics, headings and links.'),
    content: post.content_json || post.content_html || '',
    immediatelyRender: false,
    editorProps: { attributes: { class: 'prose tiptap', 'aria-label': 'Article body' } },
    onUpdate: () => scheduleRef.current(),
  });

  const doSave = useCallback(async (reason: 'autosave' | 'manual' = 'autosave') => {
    if (!editor) return null;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (inflight.current) await inflight.current.catch(() => {});
    setSave('saving');
    const body = { ...metaRef.current, content_json: editor.getJSON(), content_html: editor.getHTML(), reason };
    const p = fetch(`/api/admin/posts/${post.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Save failed'); return j; });
    inflight.current = p;
    try { const j = await p; setSave('saved'); setSavedAt(j.updated_at); setSlug(j.slug); setError(null); return j; }
    catch (e: any) { setSave('error'); setError(e.message); return null; }
    finally { inflight.current = null; }
  }, [editor, post.id]);

  const schedule = useCallback(() => {
    setSave('dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => doSave('autosave'), 1500);
  }, [doSave]);

  scheduleRef.current = schedule;

  const set = <K extends keyof Meta>(k: K, v: Meta[K]) => { setMeta(m => ({ ...m, [k]: v })); schedule(); };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (save !== 'saved') { e.preventDefault(); } };
    const keys = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); doSave('manual'); } };
    window.addEventListener('beforeunload', warn); window.addEventListener('keydown', keys);
    return () => { window.removeEventListener('beforeunload', warn); window.removeEventListener('keydown', keys); };
  }, [save, doSave]);

  const importDoc = async () => {
    const choice = await ask({ title: 'Import a document', label: 'Google Docs link (shared as “Anyone with the link”), or type “word” to upload a .docx file', confirm: 'Import' });
    if (!choice || !editor) return;
    let r: Response;
    if (/^word$/i.test(choice.trim())) {
      const [f] = await pickFiles('.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document'); if (!f) return;
      const fd = new FormData(); fd.append('file', f); r = await fetch('/api/admin/import-doc', { method: 'POST', body: fd });
    } else r = await fetch('/api/admin/import-doc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: choice.trim() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { alert(j.error || 'Import failed'); return; }
    const empty = editor.isEmpty;
    if (!empty && !confirm('Replace the current text with the imported document? Choose Cancel to add it at the end instead.')) editor.chain().focus('end').insertContent(j.html).run();
    else editor.commands.setContent(j.html, { emitUpdate: true });
    if (j.title && !metaRef.current.title) set('title', j.title);
    schedule();
  };

  const cover = async () => { const [f] = await pickFiles('image/*'); if (!f) return; try { const r = await upload(f); set('cover_image', r.url); } catch (e: any) { alert(e.message); } };
  const statusText = save === 'saving' ? 'Saving…' : save === 'dirty' ? 'Unsaved changes' : save === 'error' ? `Not saved: ${error}` : `Saved ${new Date(savedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;

  return (
    <div className="ed-shell">
      <DialogHost />
      <header className="ed-top">
        <div className="l">
          <Link className="abtn ghost" href="/admin/posts" onClick={async e => { if (save !== 'saved') { e.preventDefault(); await doSave('manual'); router.push('/admin/posts'); } }}>← Posts</Link>
          <span className="status" role="status" style={save === 'error' ? { color: 'var(--danger)' } : undefined}>
            {status === 'published' ? 'Published' : status === 'scheduled' ? 'Scheduled' : 'Draft'} · {statusText}
          </span>
        </div>
        <div className="r">
          <button className="abtn ghost" onClick={() => setPanel('history')}>History</button>
          <button className="abtn" onClick={async () => { await doSave('manual'); window.open(`/a/${slug}`, '_blank'); }}>Preview</button>
          <button className="abtn" onClick={() => setPanel('settings')}>Settings</button>
          {status === 'published'
            ? <button className="abtn primary" onClick={async () => { const j = await doSave('manual'); if (j) { setError(null); } }}>Update</button>
            : <button className="abtn primary" onClick={async () => { await doSave('manual'); setPanel('publish'); }}>{status === 'scheduled' ? 'Reschedule' : 'Continue'}</button>}
        </div>
      </header>
      {editor && <Toolbar editor={editor} onImport={importDoc} />}
      <div className="ed-page">
        <div className="ed-sec">
          <label className="sr-only" htmlFor="ed-section">Section</label>
          <select id="ed-section" value={meta.section} onChange={e => { set('section', e.target.value); set('extra_sections', meta.extra_sections.filter(x => x !== e.target.value)); }}>{sections.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select>
          <label className="ed-issue">Issue #<input type="number" min={1} value={meta.issue_number ?? ''} onChange={e => set('issue_number', e.target.value ? Math.max(1, Math.floor(Number(e.target.value))) : null)} aria-label="Issue number" /></label>
          {meta.extra_sections.length > 0 && <span className="help" style={{ margin: 0 }}>+ {meta.extra_sections.map(x => sections.find(s => s.slug === x)?.name).filter(Boolean).join(', ')}</span>}
          {post.source === 'substack' && <span className="pill">Imported from Substack</span>}
        </div>
        <Grow className="ed-title" value={meta.title} onChange={v => set('title', v)} placeholder="Headline" label="Headline" />
        <Grow className="ed-sub" value={meta.subtitle} onChange={v => set('subtitle', v)} placeholder="Subheadline: one sentence on why this matters" label="Subheadline" />
        <div className="ed-cover">
          {meta.cover_image ? (<div className="nv" style={{ margin: 0 }}>
            <div className="nv-bar"><button type="button" onClick={cover}>Replace</button><button type="button" onClick={() => set('cover_image', null)}>Remove</button></div>
            <img src={meta.cover_image} alt="" />
            <input className="ed-cap" value={meta.cover_caption || ''} placeholder="Caption, e.g. Israeli President Isaac Herzog swears in the 25th Knesset, 15 November, 2022" onChange={e => set('cover_caption', e.target.value)} />
            <input className="ed-credit" value={meta.cover_credit || ''} placeholder="Photo credit, e.g. Kobi Gideon / Government Press Office of Israel" onChange={e => set('cover_credit', e.target.value || null)} />
          </div>) : <button type="button" className="ed-cover-empty" onClick={cover}>Add the lead picture (required: it sits under the headline, as in the print layout)</button>}
        </div>
        <div className="ed-body"><EditorContent editor={editor} /></div>
      </div>

      {panel === 'settings' && <SettingsDrawer {...{ meta, set, post, sections, paidEnabled, siteUrl, slug, status }} close={() => setPanel(null)} onChanged={() => router.refresh()} />}
      {panel === 'history' && <HistoryDrawer postId={post.id} close={() => setPanel(null)} onRestore={(rev) => {
        editor?.commands.setContent(rev.content_json || rev.content_html, { emitUpdate: true });
        setMeta(m => ({ ...m, title: rev.title, subtitle: rev.subtitle })); schedule(); setPanel(null);
      }} />}
      {panel === 'publish' && <PublishModal {...{ post, meta, set, emailCount, pushCount, emailReady, siteUrl }} leadImage={meta.cover_image || (editor?.getHTML().match(/<img[^>]*src="([^"]+)"/)?.[1] ?? null)} close={() => setPanel(null)} save={doSave}
        onDone={(st, s) => { setStatus(st); setPanel(null); if (st === 'published') window.location.href = `/a/${s}`; else router.refresh(); }} />}
    </div>
  );
}

/* ---------- Settings drawer ---------- */
function SettingsDrawer({ meta, set, post, sections, paidEnabled, siteUrl, slug, status, close, onChanged }: {
  meta: Meta; set: <K extends keyof Meta>(k: K, v: Meta[K]) => void; post: EditorPost; sections: { slug: string; name: string }[];
  paidEnabled: boolean; siteUrl: string; slug: string; status: string; close: () => void; onChanged: () => void;
}) {
  const desc = meta.seo_description ?? '';
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  return (<>
    <div className="drawer-bg" onClick={close} />
    <aside className="drawer" role="dialog" aria-label="Post settings">
      <h2>Post settings <button className="abtn ghost" onClick={close} aria-label="Close">✕</button></h2>
      <div className="form-row"><label className="lbl" htmlFor="st-sec">Section</label>
        <select id="st-sec" className="field" value={meta.section} onChange={e => { set('section', e.target.value); set('extra_sections', meta.extra_sections.filter(x => x !== e.target.value)); }}>{sections.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select>
        <p className="help">The main section: shown as the label on the article.</p></div>
      <div className="form-row"><span className="lbl">Also show in</span>
        <div className="extra-secs">{sections.filter(s => s.slug !== meta.section).map(s => (
          <label key={s.slug} className="check"><input type="checkbox" checked={meta.extra_sections.includes(s.slug)} onChange={e => set('extra_sections', e.target.checked ? [...meta.extra_sections, s.slug] : meta.extra_sections.filter(x => x !== s.slug))} /><span>{s.name}</span></label>))}</div>
        <p className="help">The article also appears on these section pages, and readers who follow them get it.</p></div>
      <div className="form-row"><label className="lbl" htmlFor="st-slug">Web address</label>
        <input id="st-slug" className="field" value={meta.slug} placeholder={slug.startsWith('draft-') ? 'made from the headline' : slug} onChange={e => set('slug', e.target.value)} />
        <p className="help">{siteUrl}/a/{meta.slug || (slug.startsWith('draft-') ? '…' : slug)}{status === 'published' && ' · Changing this breaks links already shared.'}</p></div>
      <h3>Home page</h3>
      <label className="check"><input type="checkbox" checked={post.pinned} onChange={async () => { await fetch(`/api/admin/posts/${post.id}/pin`, { method: 'POST' }); onChanged(); }} disabled={status !== 'published'} />
        <span>Pin as the lead story<br /><span className="help">{status === 'published' ? 'Replaces any other pinned story. Unpin to go back to newest-first.' : 'Available once published.'}</span></span></label>
      {paidEnabled && <label className="check"><input type="checkbox" checked={meta.paid_only} onChange={e => set('paid_only', e.target.checked)} /><span>Paid subscribers only</span></label>}
      <h3>Date</h3>
      <label className="check"><input type="checkbox" checked={!!meta.display_date} onChange={e => set('display_date', e.target.checked ? (post.published_at ? new Date(post.published_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : today) : null)} />
        <span>Show a different date<br /><span className="help">{meta.display_date ? 'Readers see this date everywhere, and the article is sorted by it.' : 'Off: the article shows the moment you publish it.'}</span></span></label>
      {meta.display_date && <div className="form-row"><label className="lbl" htmlFor="st-dd">Display date</label>
        <input id="st-dd" type="date" className="field" max={today} value={meta.display_date} onChange={e => e.target.value && set('display_date', e.target.value)} />
        <p className="help">{meta.display_date < today ? 'Backdated: no email or push alert is sent for this article. Older dates also count toward which 3 articles are free.' : 'Today’s date.'}</p></div>}
      <h3>Search & social</h3>
      <div className="form-row"><label className="lbl" htmlFor="st-st">Search headline</label><input id="st-st" className="field" value={meta.seo_title ?? ''} placeholder={meta.title} onChange={e => set('seo_title', e.target.value || null)} /><p className="help">Optional. Used by Google and social cards instead of the headline.</p></div>
      <div className="form-row"><label className="lbl" htmlFor="st-sd">Search description</label><textarea id="st-sd" className="field" rows={3} value={desc} placeholder={meta.subtitle} onChange={e => set('seo_description', e.target.value || null)} />
        <p className="help" style={desc.length > 160 ? { color: 'var(--danger)' } : undefined}>{desc.length}/160 characters</p></div>
      <div className="form-row"><span className="lbl">Preview image</span>
        {meta.social_image ? <div><img src={meta.social_image} alt="" style={{ width: '100%', borderRadius: 6 }} /><button className="abtn" onClick={() => set('social_image', null)}>Remove</button></div>
          : <button className="abtn" onClick={async () => { const [f] = await pickFiles('image/*'); if (f) set('social_image', (await upload(f)).url); }}>Upload image</button>}
        <p className="help">Shown when the link is shared on X, WhatsApp or Facebook, and as the article’s picture on the home and section pages. Best at 1200×630.</p></div>
      <h3>Danger zone</h3>
      <button className="abtn danger" onClick={async () => { if (status !== 'draft' && !confirm('Delete this post permanently?')) return; await fetch(`/api/admin/posts/${post.id}`, { method: 'DELETE' }); window.location.href = '/admin/posts'; }}>Delete post</button>
    </aside>
  </>);
}

/* ---------- Revision history ---------- */
type Rev = { id: number; title: string; subtitle: string; reason: string; created_at: string; content_json?: any; content_html: string; words: number };
function HistoryDrawer({ postId, close, onRestore }: { postId: number; close: () => void; onRestore: (r: Rev) => void }) {
  const [revs, setRevs] = useState<Rev[] | null>(null);
  useEffect(() => { fetch(`/api/admin/posts/${postId}/revisions`).then(r => r.json()).then(j => setRevs(j.revisions)); }, [postId]);
  const label: Record<string, string> = { autosave: 'Autosave', manual: 'Saved', published: 'Published', restore: 'Before restore', import: 'Imported' };
  return (<>
    <div className="drawer-bg" onClick={close} />
    <aside className="drawer" role="dialog" aria-label="Revision history">
      <h2>History <button className="abtn ghost" onClick={close} aria-label="Close">✕</button></h2>
      <p className="help" style={{ marginTop: -10 }}>A version is kept every 10 minutes while you write, plus every time you save or publish.</p>
      {!revs && <p>Loading…</p>}
      {revs?.length === 0 && <p>No earlier versions yet.</p>}
      {revs?.map(r => (
        <div className="rev" key={r.id}>
          <div><strong>{new Date(r.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</strong><small>{label[r.reason] || r.reason} · {r.words.toLocaleString()} words · {r.title || 'Untitled'}</small></div>
          <button className="abtn" onClick={async () => {
            if (!confirm('Restore this version? Your current text is kept in history first.')) return;
            const j = await (await fetch(`/api/admin/posts/${postId}/revisions?id=${r.id}`)).json();
            onRestore(j.revision);
          }}>Restore</button>
        </div>))}
    </aside>
  </>);
}

/* ---------- Publish ---------- */
function PublishModal({ post, meta, set, emailCount, pushCount, emailReady, siteUrl, leadImage, close, save, onDone }: {
  post: EditorPost; meta: Meta; set: <K extends keyof Meta>(k: K, v: Meta[K]) => void; emailCount: number; pushCount: number; emailReady: boolean; siteUrl: string; leadImage: string | null;
  close: () => void; save: (r: 'manual') => Promise<any>; onDone: (s: 'published' | 'scheduled', slug: string) => void;
}) {
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [mode, setMode] = useState<'now' | 'schedule'>(post.status === 'scheduled' ? 'schedule' : 'now');
  const [when, setWhen] = useState(post.scheduled_at ? local(new Date(post.scheduled_at)) : local(new Date(Date.now() + 3600_000)));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const backdated = !!meta.display_date && meta.display_date < new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const emailed = !!post.email_sent_at;
  const go = async () => {
    if (!meta.title.trim()) { setMsg('Add a headline first.'); return; }
    if (!meta.cover_image) { setMsg('Add the lead picture first. It’s part of every article’s header.'); return; }
    if (!meta.issue_number) { setMsg('Add the issue number first (next to the section, above the headline).'); return; }
    if (!meta.social_image) { setMsg('Add a preview image first. It’s what people see when the article is shared and on the home page.'); return; }
    if (mode === 'schedule' && new Date(when).getTime() < Date.now() + 60_000) { setMsg('Pick a time in the future.'); return; }
    setBusy(true); setMsg(null);
    await save('manual');
    const r = await fetch(`/api/admin/posts/${post.id}/publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, scheduled_at: mode === 'schedule' ? new Date(when).toISOString() : null, send_email: meta.send_email, send_push: meta.send_push }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) { setMsg(j.error || 'Something went wrong.'); return; }
    onDone(j.status, j.slug);
  };
  const test = async () => { setMsg('Sending test…'); const r = await fetch(`/api/admin/posts/${post.id}/test-email`, { method: 'POST' }); const j = await r.json(); setMsg(r.ok ? `Test email sent to ${j.to}.` : j.error); };
  return (
    <div className="modal-bg" onMouseDown={e => e.target === e.currentTarget && close()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pub-h">
        <h2 id="pub-h">Ready to publish?</h2>
        <p className="help" style={{ marginBottom: 14 }}>“{meta.title || 'Untitled'}”</p>
        <div className="pub-preview">
          <div className="lbl">Preview image <span className="help" style={{ display: 'inline', margin: 0 }}>· required</span></div>
          <div className="share-card">
            {meta.social_image ? <img src={meta.social_image} alt="" /> : <div className="share-empty">No image yet</div>}
            <div className="share-text"><small>{siteUrl.replace(/^https?:\/\//, '')}</small><strong>{meta.seo_title || meta.title || 'Untitled'}</strong><span>{meta.seo_description || meta.subtitle}</span></div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" className="abtn" disabled={uploading} onClick={async () => { const [f] = await pickFiles('image/*'); if (!f) return; setUploading(true); try { set('social_image', (await upload(f)).url); setMsg(null); } catch (e: any) { setMsg(e.message); } setUploading(false); }}>{uploading ? 'Uploading…' : meta.social_image ? 'Replace image' : 'Upload image'}</button>
            {leadImage && leadImage !== meta.social_image && <button type="button" className="abtn ghost" onClick={() => { set('social_image', leadImage); setMsg(null); }}>Use the lead image</button>}
            {meta.social_image && <button type="button" className="abtn ghost" onClick={() => set('social_image', null)}>Remove</button>}
          </div>
          <p className="help">Shown when the article is shared on WhatsApp, X or Facebook, and as its picture on the home and section pages. It isn’t added to the article. Best at 1200×630.</p>
        </div>
        <label className="choice"><input type="radio" name="mode" checked={mode === 'now'} onChange={() => setMode('now')} /><span><b>Publish now</b><small>Goes live on the site immediately.</small></span></label>
        <label className="choice"><input type="radio" name="mode" checked={mode === 'schedule'} onChange={() => setMode('schedule')} /><span><b>Schedule</b><small>Publishes automatically at the time you choose (your local time).</small>
          {mode === 'schedule' && <input type="datetime-local" className="field" style={{ marginTop: 8 }} value={when} onChange={e => setWhen(e.target.value)} />}</span></label>
        {backdated ? <div className="notice" style={{ marginTop: 16 }}>Dated {new Date(meta.display_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. Backdated articles don’t send an email or push alert. Change this in Settings.</div> :
        <div style={{ borderTop: '1px solid var(--rule)', margin: '16px 0 0', paddingTop: 14 }}>
          <label className="check"><input type="checkbox" checked={meta.send_email && !emailed} disabled={emailed} onChange={e => set('send_email', e.target.checked)} />
            <span>{emailed ? 'Already emailed to subscribers' : <>Email it to <strong>{emailCount.toLocaleString()}</strong> subscriber{emailCount === 1 ? '' : 's'}</>}{!emailReady && !emailed && <><br /><span className="help">Email sending isn’t connected yet, so this is only logged on the server.</span></>}</span></label>
          <label className="check"><input type="checkbox" checked={meta.send_push && !post.push_sent_at} disabled={!!post.push_sent_at} onChange={e => set('send_push', e.target.checked)} />
            <span>Send a push notification to {pushCount.toLocaleString()} device{pushCount === 1 ? '' : 's'}</span></label>
          <button type="button" className="abtn" onClick={test}>Send me a test email</button>
        </div>}
        {msg && <div className="notice" style={{ marginTop: 14 }}>{msg}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
          <button className="abtn" onClick={close}>Keep editing</button>
          <button className="abtn primary" onClick={go} disabled={busy || uploading || !meta.social_image || !meta.cover_image || !meta.issue_number} title={!meta.cover_image ? 'Add the lead picture first' : !meta.issue_number ? 'Add the issue number first' : meta.social_image ? undefined : 'Add a preview image first'}>{busy ? 'Working…' : mode === 'now' ? 'Publish now' : 'Schedule'}</button>
        </div>
      </div>
    </div>
  );
}
