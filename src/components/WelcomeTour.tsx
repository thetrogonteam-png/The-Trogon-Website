'use client';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

/* After someone makes an account: a slim welcome bar at the top, with an optional short tour of the site.
   It stays until they close it or finish the tour. */
const KEY = 'trogon-welcome';
const STEPS = [
  { sel: '.util a[href="/briefs"]', title: 'Middle East Briefs', text: 'Short daily updates on what’s happening across the region, every morning and afternoon.' },
  { sel: 'nav.sections', title: 'Sections', text: 'Browse articles by country and topic.' },
  { sel: '#hsearch-q, button[aria-label="Search"], .hsearch', title: 'Search', text: 'Find any article or brief by a word or a name.' },
  { sel: '.games-menu', title: 'Games', text: 'Take a break with Flapping Trogon, Hold Aleppo, Oil Run and Minesweeper.' },
  { sel: '.util a[href="/account"]', title: 'Your account', text: 'Your saved articles, your reading history and which emails you get.' },
];
type Box = { x: number; y: number; w: number; h: number };

export function WelcomeTour() {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(-1); // -1: just the bar
  const [box, setBox] = useState<Box | null>(null);
  const joined = useSearchParams().has('joined'); // arriving from the sign-up form (a page change inside the site)

  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.has('joined')) { // just signed up
      try { localStorage.setItem(KEY, '1'); } catch {}
      u.searchParams.delete('joined'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); window.scrollTo(0, 0);
    }
    try { if (localStorage.getItem(KEY)) setShow(true); } catch {}
  }, [joined]);
  const close = () => { try { localStorage.removeItem(KEY); } catch {} setShow(false); setStep(-1); };
  const visible = (el: Element | null) => !!el && (el as HTMLElement).getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  /** The first matching element that's actually on screen. */
  const target = (sel: string) => [...document.querySelectorAll(sel)].find(visible) ?? null;
  /** The next step whose part of the page is on screen (some are hidden on phones). */
  const find = (from: number, dir: 1 | -1) => { for (let i = from; i >= 0 && i < STEPS.length; i += dir) if (visible(target(STEPS[i].sel))) return i; return -1; };
  const go = (i: number) => { if (i < 0) return close(); window.scrollTo({ top: 0 }); setStep(i); };
  const measure = useCallback(() => {
    if (step < 0) return setBox(null);
    const el = target(STEPS[step].sel); if (!el) return setBox(null);
    el.scrollIntoView({ block: 'nearest', inline: 'center' });
    const r = el.getBoundingClientRect(), pad = 6; setBox({ x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 });
  }, [step]);
  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => { if (step < 0) return; const f = () => measure(); addEventListener('resize', f); addEventListener('scroll', f, true); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k);
    return () => { removeEventListener('resize', f); removeEventListener('scroll', f, true); removeEventListener('keydown', k); }; }, [step, measure]);
  if (!show) return null;

  if (step < 0) return (
    <div className="wt-bar" role="status">
      <span><strong>Welcome to The Trogon!</strong> Your account is ready.</span>
      <button className="wt-go" onClick={() => go(find(0, 1))}>Show me around</button>
      <button className="wt-x" onClick={close} aria-label="Close">×</button>
    </div>
  );
  const s = STEPS[step], last = find(step + 1, 1) < 0, n = STEPS.filter((_, i) => i <= step && visible(target(STEPS[i].sel))).length;
  const total = STEPS.filter(t => visible(target(t.sel))).length;
  const vw = typeof window !== 'undefined' ? innerWidth : 1000, cw = Math.min(320, vw - 24);
  const left = box ? Math.max(12, Math.min(vw - cw - 12, box.x + box.w / 2 - cw / 2)) : 12, top = box ? box.y + box.h + 12 : 80;
  return (
    <div className="wt-layer" role="dialog" aria-modal="true" aria-labelledby="wt-t">
      <div className="wt-dim" onClick={close} />
      {box && <div className="wt-spot" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
      <div className="wt-card" style={{ left, top, width: cw }}>
        <div className="wt-step">{n} of {total}</div>
        <h3 id="wt-t">{s.title}</h3>
        <p>{s.text}</p>
        <div className="wt-btns">
          <button className="wt-skip" onClick={close}>Skip tour</button>
          <span>{find(step - 1, -1) >= 0 && <button className="wt-back" onClick={() => go(find(step - 1, -1))}>Back</button>}
            <button className="wt-next" onClick={() => (last ? close() : go(find(step + 1, 1)))} autoFocus>{last ? 'Done' : 'Next'}</button></span>
        </div>
      </div>
    </div>
  );
}
