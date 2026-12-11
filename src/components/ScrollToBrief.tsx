'use client';
import { useEffect } from 'react';

/** Brings the brief someone clicked on into view (the page can shift as fonts and images load). */
export function ScrollToBrief({ id }: { id: number }) {
  useEffect(() => {
    const go = () => document.getElementById(`brief-${id}`)?.scrollIntoView({ block: 'start' });
    go(); const t = setTimeout(go, 350); return () => clearTimeout(t);
  }, [id]);
  return null;
}
