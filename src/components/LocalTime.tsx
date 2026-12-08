'use client';
import { useEffect, useState } from 'react';

/**
 * Shows dates and times in the reader's own time zone.
 * The server renders US Eastern time first (most readers), then the browser swaps in local time.
 */
const FALLBACK_TZ = 'America/New_York';
type Fmt = 'date' | 'short' | 'datetime' | 'time' | 'ago' | 'shorttime' | 'day';

function fmt(d: Date, f: Fmt, tz?: string) {
  const o = tz ? { timeZone: tz } : {};
  switch (f) {
    case 'date': return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', ...o });
    case 'short': return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...o });
    case 'day': return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...o });
    case 'time': return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...o });
    case 'shorttime': return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...o })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...o })}`;
    case 'datetime': return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', ...o });
    case 'ago': {
      const s = (Date.now() - d.getTime()) / 1000;
      if (s < 60) return 'just now';
      if (s < 3600) return `${Math.floor(s / 60)}m ago`;
      if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
      if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...o });
    }
  }
}

export function LocalTime({ iso, f = 'date', prefix = '' }: { iso: string | Date | null | undefined; f?: Fmt; prefix?: string }) {
  const d = iso ? new Date(iso) : null;
  const [text, setText] = useState(() => (d ? fmt(d, f, FALLBACK_TZ) : ''));
  useEffect(() => { if (d) setText(fmt(d, f)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [iso, f]);
  if (!d || isNaN(d.getTime())) return null;
  return <time dateTime={d.toISOString()} suppressHydrationWarning>{prefix}{text}</time>;
}

/** "Tuesday Afternoon, December 8, 2026", in the reader's time zone. */
function edition(now: Date, tz?: string) {
  const o = tz ? { timeZone: tz } : {};
  const hour = Number(now.toLocaleString('en-US', { hour: 'numeric', hour12: false, ...o })) % 24;
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long', ...o });
  const date = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', ...o });
  return `${weekday} ${hour < 12 ? 'Morning' : 'Afternoon'}, ${date}`;
}
export function EditionDate() {
  const [text, setText] = useState(() => edition(new Date(), FALLBACK_TZ));
  useEffect(() => {
    const tick = () => setText(edition(new Date()));
    tick(); const t = setInterval(tick, 60_000); return () => clearInterval(t);
  }, []);
  return <strong suppressHydrationWarning>{text}</strong>;
}
