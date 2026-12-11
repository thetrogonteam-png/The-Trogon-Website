'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

import { GAMES } from '@/lib/games';

/** "Games" in the section menu: opens a small list of games (on hover with a mouse, on tap on phones). */
export function GamesMenu({ active }: { active?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLLIElement>(null);
  const place = () => { const r = btn.current?.getBoundingClientRect(); if (r) setPos({ left: Math.min(r.left, window.innerWidth - 270), top: r.bottom + 8 }); };
  const show = () => { place(); setOpen(true); };
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc); window.addEventListener('scroll', place, true); window.addEventListener('resize', place);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open]);
  const leaveT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  return (
    <li ref={wrap} className="games-menu"
      onPointerEnter={e => { if (e.pointerType !== 'mouse') return; clearTimeout(leaveT.current); show(); }}
      onPointerLeave={e => { if (e.pointerType !== 'mouse') return; leaveT.current = setTimeout(() => setOpen(false), 180); }}>
      <button ref={btn} type="button" aria-expanded={open} aria-haspopup="true" aria-current={active ? 'page' : undefined} onClick={() => (open ? setOpen(false) : show())}>
        Games <span aria-hidden="true">▾</span>
      </button>
      {open && pos && (
        <div className="games-pop" style={{ left: pos.left, top: pos.top }} role="menu">
          {GAMES.map(g => <Link key={g.href} href={g.href} role="menuitem" onClick={() => setOpen(false)}><strong>{g.name}</strong><span>{g.blurb}</span></Link>)}
          <p className="games-soon">More games coming soon</p>
        </div>
      )}
    </li>
  );
}
