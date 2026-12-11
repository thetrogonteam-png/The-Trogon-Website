'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { cleanBrief, briefHtml, type DayPart } from '@/lib/briefClean';
import { briefsInSlot } from '@/app/admin/actions';

/** Copied WhatsApp text can arrive as HTML; keep only its plain text and line breaks (bold is dropped). */
function htmlToText(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent || '';
    if (!(n instanceof HTMLElement)) return '';
    const tag = n.tagName;
    if (tag === 'BR') return '\n';
    if (tag === 'STYLE' || tag === 'SCRIPT') return '';
    let inner = Array.from(n.childNodes).map(walk).join('');
    if (/^(P|DIV|LI|H[1-6]|TR)$/.test(tag)) inner += '\n';
    return inner;
  };
  return walk(doc.body).replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

export function BriefForm({ action, editing, today }: { action: (fd: FormData) => void; editing: { id: number; title: string; body: string; date: string; part: DayPart } | null; today: string }) {
  const [body, setBody] = useState(editing?.body ?? '');
  const [date, setDate] = useState(editing?.date ?? today);
  const [part, setPart] = useState<DayPart>(editing?.part ?? (new Date().getHours() < 12 ? 'morning' : 'afternoon'));
  const [found, setFound] = useState<string | null>(null);
  // another brief already posted for this date and time of day: ask which goes first
  const [clash, setClash] = useState<{ id: number; title: string }[] | null>(null);
  const [pos, setPos] = useState<string>('');
  const [checking, setChecking] = useState(false);
  const asked = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const slotChanged = !editing || editing.date !== date || editing.part !== part;
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    if (asked.current || !slotChanged) return; // already answered, or an edit that stays in its slot
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setChecking(true);
    try {
      const others = await briefsInSlot(date, part, editing?.id);
      if (others.length) { setClash(others); setPos('0'); setTimeout(() => document.querySelector('.brief-order')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30); return; }
    } catch { /* if the check fails, just publish */ }
    finally { setChecking(false); }
    asked.current = true; form.current?.requestSubmit();
  };
  const confirmOrder = () => { asked.current = true; setTimeout(() => form.current?.requestSubmit(), 0); };
  const slotLabel = `${new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${part === 'morning' ? 'Morning' : 'Afternoon'}`;
  /** Cleans pasted brief text and takes its date. Runs on a paste event (desktop) and also when text simply
   *  appears in the box, because phone keyboards (iPhone and Android clipboard buttons) often insert text without one. */
  const convert = (raw: string) => {
    const c = cleanBrief(raw);
    setBody(c.body);
    if (c.date) { setDate(c.date); if (c.part) setPart(c.part); setFound(`Time taken from the brief: ${new Date(c.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, ${c.part === 'afternoon' ? 'Afternoon' : 'Morning'}.`); }
    else setFound('No date line found: using today. Pick Morning or Afternoon below.');
  };
  const paste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData?.getData('text/html') || '', plain = e.clipboardData?.getData('text/plain') || '';
    const raw = html ? htmlToText(html) : plain; if (!raw.trim()) return; // nothing readable: let the browser paste, and change() cleans it
    e.preventDefault();
    convert(raw);
  };
  // a whole brief arriving at once (a phone paste), or text that still has the WhatsApp title, sources or promo
  const looksRaw = (t: string) => /🚨|🗞|📲|news brief\s*\||^\s*sources\s*:/im.test(t) || /^\s*[-–]\s+\S/m.test(t);
  const change = (next: string) => {
    if (next.length - body.length > 40 && looksRaw(next)) convert(next);
    else setBody(next.replace(/\*/g, '')); // stars are removed as soon as they appear, however the text got in
  };
  return (
    <form ref={form} action={action} onSubmit={submit} className="panel">
      <input type="hidden" name="pos" value={clash ? pos : ''} />
      <h2>{editing ? 'Edit brief' : 'Add a brief'}</h2>
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <div className="form-row"><label className="lbl" htmlFor="bt">Title</label><input id="bt" ref={titleRef} className="field" name="title" defaultValue={editing?.title} placeholder="e.g. Eisenkot moves to oust Netanyahu" required /></div>
      <div className="brief-grid">
        <div className="form-row"><label className="lbl" htmlFor="bb">Paste the brief</label>
          <textarea id="bb" className="field" name="body" rows={14} value={body} onChange={e => change(e.target.value)} onPaste={paste} required
            placeholder={'Paste the whole brief as you post it on WhatsApp, 🚨 line, 🗞️ sources and all.\nThe title line, sources and promo are removed, the notes become bullets, * stars are removed, and the date line sets the time.'} />
          {found && <p className="help">{found}</p>}
        </div>
        <div className="form-row"><span className="lbl">Preview</span>
          <div className="brief-preview">{body.trim() ? <div className="brief-body" dangerouslySetInnerHTML={{ __html: briefHtml(body) }} /> : <p className="help">The cleaned brief shows here.</p>}</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="form-row" style={{ margin: 0 }}><label className="lbl" htmlFor="bd">Date</label><input id="bd" type="date" className="field" name="date" value={date} onChange={e => { if (e.target.value) { setDate(e.target.value); setClash(null); } }} /></div>
        <div className="form-row" style={{ margin: 0 }}><span className="lbl">Time</span>
          <div className="seg">{(['morning', 'afternoon'] as const).map(p => <label key={p} className={part === p ? 'on' : ''}><input type="radio" name="part" value={p} checked={part === p} onChange={() => { setPart(p); setClash(null); }} />{p === 'morning' ? 'Morning' : 'Afternoon'}</label>)}</div></div>
        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>{!clash && <button className="abtn primary" disabled={checking}>{editing ? 'Save changes' : 'Publish brief'}</button>}{editing && <Link className="abtn" href="/admin/briefs">Cancel</Link>}</div>
      </div>
      {clash && <p className="help bo-wait">Not published yet: choose the order below.</p>}
      {clash && (() => {
        const mine = titleRef.current?.value.trim() || 'This brief';
        const n = clash.length;
        const dup = clash.some(c => c.title.trim().toLowerCase() === mine.toLowerCase());
        return (
          <div className="brief-order" role="group" aria-labelledby="bo-h">
            <h3 id="bo-h">{n === 1 ? 'There’s already a brief' : `There are already ${n} briefs`} for {slotLabel}. Which should go first?</h3>
            <p className="help">The first one is shown on top.{dup && <strong> A brief with this same title is already posted for this time. If it’s the same brief, press Cancel.</strong>}</p>
            <div className="bo-opts">
              {Array.from({ length: n + 1 }, (_, i) => {
                const list = [...clash.map(c => c.title)]; list.splice(i, 0, `${mine}`);
                return (
                  <label key={i} className={pos === String(i) ? 'on' : ''}>
                    <input type="radio" name="bo" checked={pos === String(i)} onChange={() => setPos(String(i))} />
                    <ol>{list.map((t, j) => <li key={j} className={j === i ? 'me' : ''}>{t}{j === i && <em> (this one)</em>}</li>)}</ol>
                  </label>);
              })}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="abtn primary" onClick={confirmOrder}>{editing ? 'Save changes' : 'Publish brief'}</button>
              <button type="button" className="abtn" onClick={() => setClash(null)}>Cancel</button>
            </div>
          </div>);
      })()}
    </form>
  );
}
