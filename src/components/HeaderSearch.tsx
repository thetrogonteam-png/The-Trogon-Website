'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SECTIONS } from '@/lib/config';
import { LocalTime } from './LocalTime';
import { briefHref } from '@/lib/briefClean';

type Row = { slug: string; title: string; section: string; published_at: string; locked: boolean; snippet: string };
type BriefRow = { id: number; title: string; when: string; snippet: string };
const Icon = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
/** Renders \u0001…\u0002 highlight markers as <mark> without using innerHTML. */
const Snip = ({ t }: { t: string }) => <>{t.split(/(\u0001[^\u0002]*\u0002)/).map((p, i) => p.startsWith('\u0001') ? <mark key={i}>{p.slice(1, -1)}</mark> : p)}</>;

export function HeaderSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [adv, setAdv] = useState(false);
  const [section, setSection] = useState('');
  const [since, setSince] = useState('');
  const [sort, setSort] = useState<'relevance' | 'newest'>('relevance');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [briefs, setBriefs] = useState<BriefRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  const ready = q.trim().length >= 2 || (adv && (!!section || !!since));
  const params = (offset = 0) => new URLSearchParams({ q, section, since, sort, offset: String(offset) }).toString();

  useEffect(() => {
    if (!ready) { setRows([]); setTotal(0); setBriefs([]); return; }
    const id = ++seq.current; setLoading(true);
    const t = setTimeout(async () => {
      try {
        const j = await (await fetch(`/api/search?${params()}`)).json();
        if (id === seq.current) { setRows(j.rows); setTotal(j.total); setBriefs(j.briefs || []); setActive(-1); }
      } finally { if (id === seq.current) setLoading(false); }
    }, 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, section, since, sort, adv]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) { setOpen(false); setMobileOpen(false); } };
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close);
  }, []);

  const more = async () => { const j = await (await fetch(`/api/search?${params(rows.length)}`)).json(); setRows(r => [...r, ...j.rows]); };
  const go = (slug: string) => { setOpen(false); setMobileOpen(false); router.push(`/a/${slug}`); };
  const goBrief = (id: number) => { setOpen(false); setMobileOpen(false); router.push(briefHref(id)); };
  const count = rows.length + briefs.length; // keyboard moves through articles, then briefs
  const pick = (i: number) => { if (i < rows.length) go(rows[i].slug); else if (briefs[i - rows.length]) goBrief(briefs[i - rows.length].id); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(count - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(-1, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (count) pick(active >= 0 ? active : 0); }
    else if (e.key === 'Escape') { setOpen(false); setMobileOpen(false); input.current?.blur(); }
  };
  const showPanel = open && (ready || adv);

  return (
    <div className={`hsearch ${mobileOpen ? 'm-open' : ''}`} ref={box}>
      <button type="button" className="icon-btn hsearch-toggle" aria-label="Search" onClick={() => { setMobileOpen(true); setOpen(true); setTimeout(() => input.current?.focus(), 30); }}><Icon /></button>
      <div className="hsearch-bar" role="search">
        <span className="hsearch-ico"><Icon /></span>
        <label className="sr-only" htmlFor="hsearch-q">Search The Trogon</label>
        <input id="hsearch-q" ref={input} type="search" value={q} placeholder="Search" autoComplete="off"
          role="combobox" aria-expanded={showPanel} aria-controls="hsearch-results" aria-activedescendant={active >= 0 ? `hs-r-${active}` : undefined}
          onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
        <button type="button" className={`hsearch-adv ${adv ? 'on' : ''}`} aria-expanded={adv} onClick={() => { setAdv(a => !a); setOpen(true); input.current?.focus(); }}>Advanced</button>
        <button type="button" className="icon-btn hsearch-close" aria-label="Close search" onClick={() => { setMobileOpen(false); setOpen(false); }}>✕</button>
      </div>
      {showPanel && (
        <div className="hsearch-panel">
          {adv && (
            <div className="hsearch-filters">
              <label><span>Section</span><select value={section} onChange={e => setSection(e.target.value)}><option value="">All sections</option>{SECTIONS.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>
              <label><span>Time</span><select value={since} onChange={e => setSince(e.target.value)}><option value="">Any time</option><option value="week">Past week</option><option value="month">Past month</option><option value="year">Past year</option></select></label>
              <label><span>Order</span><select value={sort} onChange={e => setSort(e.target.value as any)}><option value="relevance">Most relevant</option><option value="newest">Most recent</option></select></label>
            </div>
          )}
          <ul id="hsearch-results" role="listbox" aria-label="Search results">
            {rows.map((r, i) => (
              <li key={r.slug + i} id={`hs-r-${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''} onMouseEnter={() => setActive(i)} onMouseDown={e => { e.preventDefault(); go(r.slug); }}>
                <span className="t">{r.title}</span>
                <span className="m">{r.section} · <LocalTime iso={r.published_at} f="day" />{r.locked && <span className="lock" title="Free with an account"><svg width="9" height="10" viewBox="0 0 10 12" aria-hidden="true"><path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5" stroke="currentColor" strokeWidth="1.5" fill="none" /><rect x="1" y="5" width="8" height="6.5" rx="1.3" fill="currentColor" /></svg>Free with an account</span>}</span>
                {r.snippet && <span className="s"><Snip t={r.snippet} /></span>}
              </li>))}
          </ul>
          {briefs.length > 0 && <>
            <p className="hsearch-group">Middle East Briefs</p>
            <ul role="listbox" aria-label="Matching briefs">
              {briefs.map((b, j) => { const i = rows.length + j; return (
                <li key={'b' + b.id} id={`hs-r-${i}`} role="option" aria-selected={i === active} className={`brief ${i === active ? 'on' : ''}`} onMouseEnter={() => setActive(i)} onMouseDown={e => { e.preventDefault(); goBrief(b.id); }}>
                  <span className="t">{b.title}</span>
                  <span className="m">Brief · {b.when}</span>
                  {b.snippet && <span className="s"><Snip t={b.snippet} /></span>}
                </li>); })}
            </ul>
          </>}
          {ready && !loading && !rows.length && !briefs.length && <p className="hsearch-empty">No articles match. Try other words{adv ? ' or loosen the filters' : ''}.</p>}
          {!ready && adv && <p className="hsearch-empty">Type at least two letters, or pick a section or time range.</p>}
          {loading && !rows.length && <p className="hsearch-empty">Searching…</p>}
          {rows.length < total && <button type="button" className="hsearch-more" onMouseDown={e => { e.preventDefault(); more(); }}>Show more ({total - rows.length})</button>}
        </div>
      )}
    </div>
  );
}
