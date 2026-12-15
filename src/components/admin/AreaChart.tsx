'use client';
import { useEffect, useRef, useState } from 'react';

type Point = { day: string; v: number; v2?: number };
const H = 190, PAD = { t: 14, r: 12, b: 26, l: 44 };
const fmtDay = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const niceMax = (m: number) => { if (m <= 4) return 4; const p = 10 ** Math.floor(Math.log10(m)); const n = [1, 2, 2.5, 5, 10].find(x => x * p >= m)!; return n * p; };

/** Line with points and a shaded area underneath; hover shows the date and exact value.
 *  With `second`, a dashed second line (v2) is drawn too, with a legend; the tooltip shows both. */
export function AreaChart({ data, label, unit, first, second }: { data: Point[]; label: string; unit: string; first?: string; second?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.floor(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const n = data.length;
  const two = !!second;
  const max = niceMax(Math.max(0, ...data.map(d => Math.max(d.v, two ? d.v2 ?? 0 : 0))));
  const iw = w - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join('');
  const line2 = two ? data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v2 ?? 0).toFixed(1)}`).join('') : '';
  const area = n ? `${line}L${x(n - 1).toFixed(1)},${PAD.t + ih}L${x(0).toFixed(1)},${PAD.t + ih}Z` : '';
  const ticks = [0, max / 2, max];
  const showDots = n <= 45;
  const h = hover !== null ? data[hover] : null;
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const total = data.reduce((a, d) => a + d.v, 0);
  return (
    <figure className="achart" ref={wrap} style={{ margin: 0 }}>
      {two && <div className="achart-legend"><span><i className="k1" />{first}{data.at(-1) && <b>{data.at(-1)!.v.toLocaleString()}</b>}</span><span><i className="k2" />{second}{data.at(-1) && <b>{(data.at(-1)!.v2 ?? 0).toLocaleString()}</b>}</span></div>}
      <svg width={w} height={H} role="img" aria-label={`${label}. ${n} days, from ${data[0] ? fmtDay(data[0].day) : ''} to ${data.at(-1) ? fmtDay(data.at(-1)!.day) : ''}. Peak ${Math.max(0, ...data.map(d => d.v)).toLocaleString()} ${unit}.`}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} className="achart-grid" />
            <text x={PAD.l - 8} y={y(t)} className="achart-axis" textAnchor="end" dominantBaseline="middle">{t >= 1000 ? `${(t / 1000).toFixed(t % 1000 ? 1 : 0)}k` : t}</text>
          </g>
        ))}
        {n > 0 && <>
          <text x={x(0)} y={H - 6} className="achart-axis" textAnchor="start">{fmtDay(data[0].day)}</text>
          {n > 2 && <text x={x(Math.floor((n - 1) / 2))} y={H - 6} className="achart-axis" textAnchor="middle">{fmtDay(data[Math.floor((n - 1) / 2)].day)}</text>}
          <text x={x(n - 1)} y={H - 6} className="achart-axis" textAnchor="end">{fmtDay(data[n - 1].day)}</text>
          <path d={area} className="achart-area" />
          {two && <path d={line2} className="achart-line2" />}
          <path d={line} className="achart-line" />
          {showDots && two && data.map((d, i) => <circle key={'b' + d.day} cx={x(i)} cy={y(d.v2 ?? 0)} r={hover === i ? 5 : 3.5} className="achart-dot2" />)}
          {showDots && data.map((d, i) => <circle key={d.day} cx={x(i)} cy={y(d.v)} r={hover === i ? 5 : 3.5} className="achart-dot" />)}
          {h && hover !== null && <>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} className="achart-cross" />
            {!showDots && <circle cx={x(hover)} cy={y(h.v)} r={5} className="achart-dot" />}
            {!showDots && two && <circle cx={x(hover)} cy={y(h.v2 ?? 0)} r={5} className="achart-dot2" />}
          </>}
          <rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} style={{ cursor: 'crosshair' }} />
        </>}
      </svg>
      {h && hover !== null && (
        <div className="achart-tip" style={{ left: Math.min(Math.max(x(hover), 90), w - 90), top: Math.max(0, y(two ? Math.max(h.v, h.v2 ?? 0) : h.v) - (two ? 84 : 52)) }} role="status">
          {two ? <><span className="r"><i className="k1" />{first} <strong>{h.v.toLocaleString()}</strong></span><span className="r"><i className="k2" />{second} <strong>{(h.v2 ?? 0).toLocaleString()}</strong></span></> : <><strong>{h.v.toLocaleString()}</strong> {unit}</>}<span>{fmtDay(h.day)}</span>
        </div>
      )}
      <figcaption className="sr-only">{label}: {total.toLocaleString()} {unit} in total.</figcaption>
      <details className="achart-table"><summary>Show as table</summary>
        <table className="data"><thead><tr><th>Date</th><th className="num">{two ? first : unit}</th>{two && <th className="num">{second}</th>}</tr></thead>
          <tbody>{[...data].reverse().map(d => <tr key={d.day}><td>{fmtDay(d.day)}</td><td className="num">{d.v.toLocaleString()}</td>{two && <td className="num">{(d.v2 ?? 0).toLocaleString()}</td>}</tr>)}</tbody></table>
      </details>
    </figure>
  );
}
