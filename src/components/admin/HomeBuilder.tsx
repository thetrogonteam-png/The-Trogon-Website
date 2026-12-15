'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { hiddenNow,
  BLOCK_LABELS, ROW_PRESETS, newBlock, newRow, setRowPreset, resolveLayout, phoneBlocks, uid,
  type Article, type Block, type BlockType, type HomeLayout, type Row, type RowPreset, type SlotSource, type StoryStyle,
} from '@/lib/homeLayout';

type Sec = { slug: string; name: string };
type Sel = { kind: 'block'; id: string } | { kind: 'row'; id: string } | null;
type Props = { initial: HomeLayout; hasDraft: boolean; articles: Article[]; popularIds: number[]; sections: Sec[] };

const STYLE_NAMES: Record<StoryStyle, string> = { lead: 'Big lead (large photo)', 'image-top': 'Photo on top', 'image-left': 'Small photo on the left', 'headline-summary': 'Headline + summary', headline: 'Headline only' };
const BLOCK_ORDER: BlockType[] = ['package', 'story', 'grid', 'list', 'latest', 'divider', 'button', 'text', 'mostRead', 'briefs', 'signup', 'games'];
const MAX_SLOTS: Partial<Record<BlockType, number>> = { package: 3, grid: 8, list: 10 };

/** Small column diagram for a row preset. */
const PresetIcon = ({ p }: { p: RowPreset }) => (
  <span className="hb-preset-ico" aria-hidden="true">{ROW_PRESETS[p].cols.map((c, i) => <i key={i} style={{ flex: c }} />)}</span>
);

export function HomeBuilder({ initial, hasDraft, articles, popularIds, sections }: Props) {
  const [layout, setLayout] = useState<HomeLayout>(initial);
  const [sel, setSel] = useState<Sel>(null);
  const [mode, setMode] = useState<'desktop' | 'phone'>('desktop');
  const [save, setSave] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const [draftExists, setDraftExists] = useState(hasDraft);
  const [toast, setToast] = useState<string | null>(null);
  const [panel, setPanel] = useState<null | 'versions' | { addBlock: { row: string; col: number } } | { addRow: number }>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestLayout = useRef(layout); latestLayout.current = layout;
  const secName = useCallback((s: string) => sections.find(x => x.slug === s)?.name ?? s, [sections]);
  const resolved = useMemo(() => resolveLayout(layout, articles, popularIds), [layout, articles, popularIds]);
  const insp = useRef<HTMLElement>(null);
  // phones: the settings panel is under the page, so scroll to it when a block or row is picked
  useEffect(() => { if (sel && matchMedia('(max-width: 1000px)').matches) insp.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [sel?.kind, sel?.id]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2800); return () => clearTimeout(t); }, [toast]);

  const persist = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    setSave('saving');
    const r = await fetch('/api/admin/home-layout', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ layout: latestLayout.current }) });
    if (r.ok) { setSave('saved'); setDraftExists(true); } else setSave('error');
    return r.ok;
  }, []);
  const update = useCallback((fn: (l: HomeLayout) => HomeLayout) => {
    setLayout(l => fn(structuredClone(l)));
    setSave('dirty');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(persist, 900);
  }, [persist]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (save === 'dirty' || save === 'saving') e.preventDefault(); };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [save]);

  /* ---------- layout helpers ---------- */
  const findBlock = (l: HomeLayout, id: string) => {
    for (const r of l.rows) for (let c = 0; c < r.columns.length; c++) { const i = r.columns[c].findIndex(b => b.id === id); if (i >= 0) return { row: r, col: c, index: i, block: r.columns[c][i] }; }
    return null;
  };
  const selectedBlock = sel?.kind === 'block' ? findBlock(layout, sel.id) : null;
  const selectedRow = sel?.kind === 'row' ? layout.rows.find(r => r.id === sel.id) : null;
  const patchBlock = (id: string, patch: Partial<Block>) => update(l => { const f = findBlock(l, id); if (f) Object.assign(f.row.columns[f.col][f.index], patch); return l; });
  const removeBlock = (id: string) => { update(l => { const f = findBlock(l, id); if (f) f.row.columns[f.col].splice(f.index, 1); return l; }); setSel(null); };
  const duplicateBlock = (id: string) => update(l => { const f = findBlock(l, id); if (f) f.row.columns[f.col].splice(f.index + 1, 0, { ...structuredClone(f.block), id: uid() }); return l; });
  const moveBlockTo = (id: string, rowId: string, col: number, index: number) => update(l => {
    const f = findBlock(l, id); if (!f) return l;
    const [b] = f.row.columns[f.col].splice(f.index, 1);
    const target = l.rows.find(r => r.id === rowId); if (!target) return l;
    const adj = f.row.id === rowId && f.col === col && f.index < index ? index - 1 : index;
    target.columns[col].splice(Math.max(0, Math.min(adj, target.columns[col].length)), 0, b);
    return l;
  });
  const nudge = (id: string, dir: -1 | 1) => { const f = findBlock(layout, id); if (f) moveBlockTo(id, f.row.id, f.col, f.index + (dir > 0 ? 2 : -1)); };
  const addBlock = (rowId: string, col: number, type: BlockType) => {
    const b = newBlock(type);
    update(l => { l.rows.find(r => r.id === rowId)?.columns[col].push(b); return l; });
    setSel({ kind: 'block', id: b.id }); setPanel(null);
  };
  const addRow = (at: number, preset: RowPreset) => { const r = newRow(preset); update(l => { l.rows.splice(at, 0, r); return l; }); setSel({ kind: 'row', id: r.id }); setPanel(null); };
  const moveRow = (id: string, dir: -1 | 1) => update(l => { const i = l.rows.findIndex(r => r.id === id); const j = i + dir; if (i < 0 || j < 0 || j >= l.rows.length) return l; [l.rows[i], l.rows[j]] = [l.rows[j], l.rows[i]]; return l; });
  const removeRow = (id: string) => { if (!confirm('Delete this row and everything in it?')) return; update(l => { l.rows = l.rows.filter(r => r.id !== id); return l; }); setSel(null); };
  const duplicateRow = (id: string) => update(l => { const i = l.rows.findIndex(r => r.id === id); if (i < 0) return l; const c = structuredClone(l.rows[i]); c.id = uid(); c.columns = c.columns.map(col => col.map(b => ({ ...b, id: uid() }))); l.rows.splice(i + 1, 0, c); return l; });

  /* ---------- actions ---------- */
  const preview = async () => { await persist(); window.open('/?preview=draft', '_blank'); };
  const publish = async () => {
    if (!(await persist())) return;
    const r = await fetch('/api/admin/home-layout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'publish' }) });
    if (r.ok) { setDraftExists(false); setToast('Published. Your home page is live.'); } else setToast('Publishing failed. Try again.');
  };
  const discard = async () => {
    if (!confirm('Throw away your unpublished changes and go back to the live layout?')) return;
    const j = await (await fetch('/api/admin/home-layout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'discard' }) })).json();
    setLayout(j.layout); setDraftExists(false); setSave('saved'); setSel(null); setToast('Changes discarded.');
  };

  /* ---------- drag & drop ---------- */
  const DropZone = ({ rowId, col, index }: { rowId: string; col: number; index: number }) => (
    <div className={`hb-drop ${drag ? 'on' : ''}`} onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add('over'); }} onDragLeave={e => e.currentTarget.classList.remove('over')}
      onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove('over'); const id = e.dataTransfer.getData('text/plain'); if (id) moveBlockTo(id, rowId, col, index); setDrag(null); }} />
  );

  const BlockCard = ({ b, row, col, index }: { b: Block; row?: Row; col?: number; index?: number }) => {
    const items = resolved.get(b.id) ?? [];
    const hidden = mode === 'phone' && layout.phone?.hidden.includes(b.id);
    let body: React.ReactNode = null;
    if (BLOCK_LABELS[b.type].stories) body = items.length ? <ol className="hb-heds">{items.map(a => <li key={a.id}>{a.thumb && <img src={a.thumb} alt="" />}<span>{a.title}</span></li>)}</ol> : <p className="hb-empty">No matching articles yet</p>;
    else if (b.type === 'divider') body = <p className="hb-div"><strong>{b.title}</strong>{b.links.map((l, i) => <span key={i}>{l.label}</span>)}</p>;
    else if (b.type === 'button') body = <p><span className="hb-btn">{b.label}</span></p>;
    else if (b.type === 'text') body = <p className="hb-txt">{b.title && <strong>{b.title} </strong>}{b.body.slice(0, 90)}</p>;
    else if (b.type === 'mostRead') body = <p className="hb-txt">Top {b.count} most-read articles</p>;
    return (
      <div className={`hb-block ${sel?.kind === 'block' && sel.id === b.id ? 'sel' : ''} ${hidden || hiddenNow(b) ? 'hid' : ''}`} draggable
        onDragStart={e => { e.dataTransfer.setData('text/plain', b.id); e.dataTransfer.effectAllowed = 'move'; setDrag(b.id); }} onDragEnd={() => setDrag(null)}
        onClick={e => { e.stopPropagation(); setSel({ kind: 'block', id: b.id }); }} role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && setSel({ kind: 'block', id: b.id })}
        aria-label={`${BLOCK_LABELS[b.type].name}. Click to edit, drag to move.`}>
        <div className="hb-block-head"><span className="hb-grip" aria-hidden="true">⠿</span>{BLOCK_LABELS[b.type].name}
          {b.hidden && <span className={`hb-later ${hiddenNow(b) ? '' : 'live'}`}>{!hiddenNow(b) ? 'Showing now' : b.showOn ? `Hidden · shows ${new Date(b.showOn).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Hidden'}</span>}
          {mode !== 'phone' && <button className="hb-eye" title={b.hidden ? 'Show this block to readers' : 'Hide this block from readers and keep it for later'} onClick={e => { e.stopPropagation(); patchBlock(b.id, { hidden: !b.hidden, showOn: null } as any); }}>{b.hidden ? 'Unhide' : 'Hide'}</button>}
          {mode === 'phone' && <button className="hb-eye" onClick={e => { e.stopPropagation(); togglePhoneHidden(b.id); }}>{hidden ? 'Show on phones' : 'Hide on phones'}</button>}
        </div>
        {body}
      </div>
    );
  };

  /* ---------- phone ---------- */
  const phoneList = phoneBlocks(layout, true);
  const setPhoneOrder = (ids: string[]) => update(l => { l.phone = { order: ids, hidden: l.phone?.hidden ?? [] }; return l; });
  const togglePhoneHidden = (id: string) => update(l => { const p = l.phone ?? { order: phoneBlocks(l, true).map(b => b.id), hidden: [] }; p.hidden = p.hidden.includes(id) ? p.hidden.filter(x => x !== id) : [...p.hidden, id]; l.phone = p; return l; });
  const movePhone = (id: string, to: number) => { const ids = phoneList.map(b => b.id).filter(x => x !== id); ids.splice(to, 0, id); setPhoneOrder(ids); };

  const statusText = { saved: draftExists ? 'Draft saved · not published yet' : 'Up to date with your live home page', dirty: 'Unsaved changes…', saving: 'Saving…', error: 'Couldn’t save. Check your connection.' }[save];

  return (
    <div className="ed-shell hb">
      <header className="ed-top">
        <div className="l"><Link className="abtn ghost" href="/admin">← Dashboard</Link><strong>Home page</strong><span className="status">{statusText}</span></div>
        <div className="r">
          <div className="hb-mode" role="tablist" aria-label="Layout">
            <button role="tab" aria-selected={mode === 'desktop'} className={mode === 'desktop' ? 'on' : ''} onClick={() => setMode('desktop')}>Desktop</button>
            <button role="tab" aria-selected={mode === 'phone'} className={mode === 'phone' ? 'on' : ''} onClick={() => setMode('phone')}>Phone</button>
          </div>
          <button className="abtn ghost" onClick={() => setPanel('versions')}>Versions</button>
          {draftExists && <button className="abtn ghost" onClick={discard}>Discard changes</button>}
          <button className="abtn" onClick={preview}>Preview</button>
          <button className="abtn primary" onClick={publish} disabled={!draftExists && save === 'saved'}>Publish</button>
        </div>
      </header>

      <div className="hb-body">
        <div className="hb-canvas" onClick={() => setSel(null)}>
          {mode === 'desktop' ? (<>
            <p className="hb-hint">Drag blocks to move them, including into other columns. Click a block or a row to edit it. Changes save as a draft; readers see them only after you press <strong>Publish</strong>.</p>
            <AddRowButton onClick={() => setPanel({ addRow: 0 })} />
            {layout.rows.map((r, ri) => (
              <div key={r.id}>
                <section className={`hb-row ${sel?.kind === 'row' && sel.id === r.id ? 'sel' : ''}`}>
                  <div className="hb-row-bar" onClick={e => { e.stopPropagation(); setSel({ kind: 'row', id: r.id }); }}>
                    <PresetIcon p={r.preset} /><span>{ROW_PRESETS[r.preset].label}</span>
                    <span className="hb-row-acts">
                      <button onClick={e => { e.stopPropagation(); moveRow(r.id, -1); }} disabled={ri === 0} aria-label="Move row up">↑</button>
                      <button onClick={e => { e.stopPropagation(); moveRow(r.id, 1); }} disabled={ri === layout.rows.length - 1} aria-label="Move row down">↓</button>
                      <button onClick={e => { e.stopPropagation(); duplicateRow(r.id); }}>Duplicate</button>
                      <button onClick={e => { e.stopPropagation(); removeRow(r.id); }}>Delete</button>
                    </span>
                  </div>
                  <div className="hb-cols" style={{ gridTemplateColumns: ROW_PRESETS[r.preset].cols.map(c => `minmax(0, ${c}fr)`).join(' ') }}>
                    {r.columns.map((col, ci) => (
                      <div className="hb-col" key={ci}>
                        <DropZone rowId={r.id} col={ci} index={0} />
                        {col.map((b, bi) => <div key={b.id}><BlockCard b={b} row={r} col={ci} index={bi} /><DropZone rowId={r.id} col={ci} index={bi + 1} /></div>)}
                        <button className="hb-add" onClick={e => { e.stopPropagation(); setPanel({ addBlock: { row: r.id, col: ci } }); }}>+ Add block</button>
                      </div>
                    ))}
                  </div>
                </section>
                <AddRowButton onClick={() => setPanel({ addRow: ri + 1 })} />
              </div>
            ))}
          </>) : (
            <div className="hb-phone">
              <p className="hb-hint">Phones show one column. It follows your desktop layout automatically; here you can change the order or hide blocks on phones only. New desktop blocks appear at the bottom until you move them.</p>
              <div className="hb-phone-frame">
                {phoneList.map((b, i) => (
                  <div key={b.id} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) movePhone(id, i); setDrag(null); }}>
                    <BlockCard b={b} />
                    <div className="hb-phone-acts">
                      <button onClick={() => movePhone(b.id, Math.max(0, i - 1))} disabled={i === 0} aria-label="Move up">↑</button>
                      <button onClick={() => movePhone(b.id, i + 1)} disabled={i === phoneList.length - 1} aria-label="Move down">↓</button>
                    </div>
                  </div>
                ))}
              </div>
              {layout.phone && <button className="abtn" onClick={() => update(l => { l.phone = null; return l; })}>Reset phone layout to match desktop</button>}
            </div>
          )}
        </div>

        <aside className="hb-inspector" aria-label="Settings" ref={insp}>
          {!sel && <div className="hb-insp-empty"><h2>Edit your home page</h2><p>Select a block or a row to change it. Use <strong>+ Add block</strong> in any column, or <strong>+ Add row</strong> between rows.</p>
            <p>Story slots can be a specific article, or a rule like <em>Newest</em>, <em>Newest in Israel</em> or <em>Most popular</em>. Rules never repeat an article that’s already higher on the page.</p></div>}
          {selectedRow && (
            <div>
              <h2>Row</h2>
              <p className="help">Choose how many columns this row has. Blocks in removed columns move into the last column.</p>
              <div className="hb-presets">{(Object.keys(ROW_PRESETS) as RowPreset[]).map(p => (
                <button key={p} className={selectedRow.preset === p ? 'on' : ''} onClick={() => update(l => { const i = l.rows.findIndex(r => r.id === selectedRow.id); l.rows[i] = setRowPreset(l.rows[i], p); return l; })}>
                  <PresetIcon p={p} /><span>{ROW_PRESETS[p].label}</span></button>))}
              </div>
            </div>
          )}
          {selectedBlock && <Inspector key={selectedBlock.block.id} b={selectedBlock.block} articles={articles} sections={sections} secName={secName}
            onChange={p => patchBlock(selectedBlock.block.id, p)} onDelete={() => removeBlock(selectedBlock.block.id)} onDuplicate={() => duplicateBlock(selectedBlock.block.id)}
            onUp={() => nudge(selectedBlock.block.id, -1)} onDown={() => nudge(selectedBlock.block.id, 1)}
            place={`${selectedBlock.row.id}:${selectedBlock.col}`}
            places={layout.rows.flatMap((r, ri) => r.columns.map((_, c) => ({ v: `${r.id}:${c}`, label: `Row ${ri + 1} · ${r.columns.length === 1 ? 'full width' : `column ${c + 1} of ${r.columns.length}`}` })))}
            onMoveTo={v => { const [rid, c] = v.split(':'); const row = layout.rows.find(r => r.id === rid); if (row) moveBlockTo(selectedBlock.block.id, rid, Number(c), row.columns[Number(c)].length); }} />}
        </aside>
      </div>

      {panel && typeof panel === 'object' && 'addBlock' in panel && (
        <Modal title="Add a block" onClose={() => setPanel(null)}>
          <div className="hb-types">{BLOCK_ORDER.map(t => (
            <button key={t} onClick={() => addBlock(panel.addBlock.row, panel.addBlock.col, t)}><strong>{BLOCK_LABELS[t].name}</strong><span>{BLOCK_LABELS[t].help}</span></button>))}</div>
        </Modal>
      )}
      {panel && typeof panel === 'object' && 'addRow' in panel && (
        <Modal title="Add a row" onClose={() => setPanel(null)}>
          <div className="hb-presets big">{(Object.keys(ROW_PRESETS) as RowPreset[]).map(p => (
            <button key={p} onClick={() => addRow(panel.addRow, p)}><PresetIcon p={p} /><span>{ROW_PRESETS[p].label}</span></button>))}</div>
        </Modal>
      )}
      {panel === 'versions' && <Versions onClose={() => setPanel(null)} onRestore={l => { setLayout(l); setDraftExists(true); setSave('saved'); setPanel(null); setToast('Version restored as your draft. Preview it, then Publish.'); }} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

const AddRowButton = ({ onClick }: { onClick: () => void }) => <div className="hb-addrow"><button onClick={e => { e.stopPropagation(); onClick(); }}>+ Add row</button></div>;

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal hb-modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2 style={{ display: 'flex', justifyContent: 'space-between' }}>{title}<button className="abtn ghost" onClick={onClose} aria-label="Close">✕</button></h2>
        {children}
      </div>
    </div>
  );
}

function Versions({ onClose, onRestore }: { onClose: () => void; onRestore: (l: HomeLayout) => void }) {
  const [list, setList] = useState<{ id: number; status: string; published_at: string; rows: number }[] | null>(null);
  useEffect(() => { fetch('/api/admin/home-layout').then(r => r.json()).then(j => setList(j.versions)); }, []);
  return (
    <Modal title="Published versions" onClose={onClose}>
      <p className="help" style={{ marginTop: -6 }}>Restoring copies a version into your draft. Nothing changes for readers until you publish.</p>
      {!list && <p>Loading…</p>}
      {list?.length === 0 && <p>You haven’t published a layout yet. Readers currently see the starting layout.</p>}
      {list?.map(v => (
        <div className="rev" key={v.id}>
          <div><strong>{new Date(v.published_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</strong><small>{v.status === 'published' ? 'Live now' : 'Earlier version'} · {v.rows} rows</small></div>
          <button className="abtn" onClick={async () => { const j = await (await fetch('/api/admin/home-layout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'restore', id: v.id }) })).json(); if (j.ok) onRestore(j.layout); }}>Restore</button>
        </div>))}
    </Modal>
  );
}

/* ---------- Block settings ---------- */
const toLocalInput = (iso: string) => { const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
function Inspector({ b, articles, sections, secName, onChange, onDelete, onDuplicate, onUp, onDown, place, places, onMoveTo }: {
  b: Block; articles: Article[]; sections: Sec[]; secName: (s: string) => string;
  onChange: (p: Partial<Block>) => void; onDelete: () => void; onDuplicate: () => void; onUp: () => void; onDown: () => void;
  place: string; places: { v: string; label: string }[]; onMoveTo: (v: string) => void;
}) {
  const field = (label: string, el: React.ReactNode, help?: string) => <div className="form-row"><label className="lbl">{label}</label>{el}{help && <p className="help">{help}</p>}</div>;
  const text = (k: string, v: string, ph = '') => <input className="field" value={v} placeholder={ph} onChange={e => onChange({ [k]: e.target.value } as any)} />;
  const slotsEditor = (slots: SlotSource[], max: number, label = 'Stories') => (
    <div className="form-row">
      <label className="lbl">{label}</label>
      {slots.map((s, i) => (
        <div className="hb-slot" key={i}>
          <span className="hb-slot-n">{i + 1}</span>
          <SlotEditor value={s} articles={articles} sections={sections} onChange={v => { const n = [...slots]; n[i] = v; onChange({ slots: n } as any); }} />
          {slots.length > 1 && <button className="abtn ghost" aria-label="Remove story" onClick={() => onChange({ slots: slots.filter((_, k) => k !== i) } as any)}>✕</button>}
        </div>))}
      {slots.length < max && <button className="abtn" onClick={() => onChange({ slots: [...slots, { kind: 'latest' }] } as any)}>+ Add story</button>}
    </div>
  );
  return (
    <div>
      <h2>{BLOCK_LABELS[b.type].name}</h2>
      <p className="help" style={{ marginTop: -8 }}>{BLOCK_LABELS[b.type].help}</p>
      {b.type === 'package' && (<>
        {slotsEditor(b.slots, 3, 'Stories (the first gets the photo and summary)')}
        {field('Photo side', <select className="field" value={b.imageSide} onChange={e => onChange({ imageSide: e.target.value } as any)}><option value="right">Right</option><option value="left">Left</option></select>)}
        <label className="check"><input type="checkbox" checked={b.boxed} onChange={e => onChange({ boxed: e.target.checked } as any)} /><span>Draw a box around it</span></label>
        {b.boxed && field('Box heading', text('boxTitle', b.boxTitle, 'The latest from The Trogon.'))}
        {b.boxed && <label className="check"><input type="checkbox" checked={b.boxFooter} onChange={e => onChange({ boxFooter: e.target.checked } as any)} /><span>Show “For more stories you can read free, sign up.” to signed-out readers</span></label>}
      </>)}
      {b.type === 'story' && (<>
        <div className="form-row"><label className="lbl">Story</label><SlotEditor value={b.slot} articles={articles} sections={sections} onChange={v => onChange({ slot: v } as any)} /></div>
        {field('Style', <select className="field" value={b.style} onChange={e => onChange({ style: e.target.value } as any)}>{(Object.keys(STYLE_NAMES) as StoryStyle[]).map(s => <option key={s} value={s}>{STYLE_NAMES[s]}</option>)}</select>)}
      </>)}
      {b.type === 'grid' && (<>
        {field('Columns', <select className="field" value={b.columns} onChange={e => onChange({ columns: Number(e.target.value) } as any)}><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select>)}
        {field('Style', <select className="field" value={b.style} onChange={e => onChange({ style: e.target.value } as any)}><option value="image-top">Photo on top</option><option value="headline-summary">Headline + summary</option><option value="headline">Headline only</option></select>)}
        {slotsEditor(b.slots, 8)}
      </>)}
      {b.type === 'list' && (<>
        {field('Title', text('title', b.title, 'e.g. Analysis'))}
        {field('Title links to', text('link', b.link, '/s/israel'), 'Optional. A section page or any web address.')}
        <label className="check"><input type="checkbox" checked={b.numbered} onChange={e => onChange({ numbered: e.target.checked } as any)} /><span>Numbered list</span></label>
        {slotsEditor(b.slots, 10, 'Headlines')}
      </>)}
      {b.type === 'latest' && (<>
        {field('How many', <input className="field" type="number" min={1} max={12} value={b.count} onChange={e => onChange({ count: Math.max(1, Math.min(12, Number(e.target.value) || 1)) } as any)} />)}
        {field('Style', <select className="field" value={b.style} onChange={e => onChange({ style: e.target.value } as any)}><option value="grid">Cards with photos</option><option value="list">Headline list</option></select>)}
      </>)}
      {b.type === 'mostRead' && (<>
        {field('Title', text('title', b.title))}
        {field('How many', <input className="field" type="number" min={3} max={10} value={b.count} onChange={e => onChange({ count: Math.max(3, Math.min(10, Number(e.target.value) || 5)) } as any)} />)}
      </>)}
      {b.type === 'divider' && (<>
        {field('Title', text('title', b.title, 'e.g. Iran War'))}
        {field('Title links to', text('link', b.link, '/s/iran-turkey'), 'Optional.')}
        <div className="form-row"><label className="lbl">Extra links next to the title</label>
          {b.links.map((l, i) => (
            <div className="hb-slot" key={i}>
              <input className="field" value={l.label} placeholder="Label, e.g. What to Know" onChange={e => { const n = [...b.links]; n[i] = { ...l, label: e.target.value }; onChange({ links: n } as any); }} />
              <input className="field" value={l.url} placeholder="/a/… or https://…" onChange={e => { const n = [...b.links]; n[i] = { ...l, url: e.target.value }; onChange({ links: n } as any); }} />
              <button className="abtn ghost" aria-label="Remove link" onClick={() => onChange({ links: b.links.filter((_, k) => k !== i) } as any)}>✕</button>
            </div>))}
          {b.links.length < 6 && <button className="abtn" onClick={() => onChange({ links: [...b.links, { label: '', url: '' }] } as any)}>+ Add link</button>}
          <p className="help">Tip: link to an article with /a/its-address, or a section with /s/israel.</p>
        </div>
      </>)}
      {b.type === 'button' && (<>
        {field('Text', text('label', b.label))}
        {field('Links to', text('url', b.url, '/games/flapping-trogon'))}
        {field('Look', <select className="field" value={b.variant} onChange={e => onChange({ variant: e.target.value } as any)}><option value="solid">Teal button</option><option value="outline">Outlined button</option></select>)}
        {field('Position', <select className="field" value={b.align} onChange={e => onChange({ align: e.target.value } as any)}><option value="left">Left</option><option value="center">Centered</option></select>)}
      </>)}
      {b.type === 'text' && (<>
        {field('Title', text('title', b.title, 'Optional'))}
        {field('Text', <textarea className="field" rows={5} value={b.body} onChange={e => onChange({ body: e.target.value } as any)} />, 'Leave a blank line between paragraphs.')}
      </>)}
      {(b.type === 'briefs' || b.type === 'signup' || b.type === 'games') && <p className="help">This block has no settings. Move it wherever you like.</p>}
      <div className="form-row hb-vis" style={{ marginTop: 16 }}>
        <label className="lbl">Visibility</label>
        <label className="check"><input type="checkbox" checked={!!b.hidden} onChange={e => onChange({ hidden: e.target.checked, showOn: null } as any)} /><span>Hide from readers (save for later)</span></label>
        {b.hidden && <>
          <label className="lbl" style={{ marginTop: 10 }}>Show automatically on <span style={{ fontWeight: 400 }}>(optional)</span></label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="field" type="datetime-local" value={b.showOn ? toLocalInput(b.showOn) : ''} onChange={e => onChange({ showOn: e.target.value ? new Date(e.target.value).toISOString() : null } as any)} />
            {b.showOn && <button className="abtn ghost" onClick={() => onChange({ showOn: null } as any)}>Clear</button>}
          </div>
          <p className="help">{b.showOn ? (Date.parse(b.showOn) <= Date.now() ? 'That time has passed, so readers see this block now.' : 'It appears on the home page by itself at that time (your local time). Publish the home page for this to take effect.') : 'Readers won’t see this block until you unhide it and publish. Its articles go to the other blocks meanwhile.'}</p>
        </>}
      </div>
      {places.length > 1 && field('Place', <select className="field" value={place} onChange={e => onMoveTo(e.target.value)}>{places.map(p => <option key={p.v} value={p.v}>{p.label}</option>)}</select>, 'Moves this block to another row or column (handy on a phone, where dragging doesn’t work).')}
      <div className="hb-insp-acts">
        <button className="abtn" onClick={onUp}>Move up</button><button className="abtn" onClick={onDown}>Move down</button>
        <button className="abtn" onClick={onDuplicate}>Duplicate</button><button className="abtn danger" onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}

function SlotEditor({ value, articles, sections, onChange }: { value: SlotSource; articles: Article[]; sections: Sec[]; onChange: (v: SlotSource) => void }) {
  const [filter, setFilter] = useState('');
  const kind = value.kind === 'section' ? `section:${value.section}` : value.kind;
  const list = articles.filter(a => !filter || a.title.toLowerCase().includes(filter.toLowerCase())).slice(0, 60);
  return (
    <div className="hb-slot-ed">
      <select className="field" value={kind} onChange={e => {
        const v = e.target.value;
        if (v === 'article') onChange({ kind: 'article', id: articles[0]?.id ?? 0 });
        else if (v.startsWith('section:')) onChange({ kind: 'section', section: v.slice(8) });
        else onChange({ kind: v as 'latest' | 'popular' });
      }}>
        <option value="latest">Newest (fills automatically)</option>
        <option value="popular">Most popular (fills automatically)</option>
        {sections.map(s => <option key={s.slug} value={`section:${s.slug}`}>Newest in {s.name}</option>)}
        <option value="article">A specific article…</option>
      </select>
      {value.kind === 'article' && (<>
        <input className="field" placeholder="Search your articles" value={filter} onChange={e => setFilter(e.target.value)} />
        <select className="field" size={Math.min(6, Math.max(2, list.length))} value={value.id} onChange={e => onChange({ kind: 'article', id: Number(e.target.value) })}>
          {!list.some(a => a.id === value.id) && <option value={value.id}>{articles.find(a => a.id === value.id)?.title ?? 'Pick an article'}</option>}
          {list.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
        </select>
      </>)}
    </div>
  );
}
