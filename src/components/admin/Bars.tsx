/** Minimal bar chart (no chart library needed). */
export function Bars({ data, label }: { data: { day: string; v: number }[]; label: string }) {
  const peak = Math.max(0, ...data.map(d => d.v)); const max = Math.max(1, peak);
  const fmt = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <figure style={{ margin: 0 }} aria-label={label}>
      <div className="bars" role="img" aria-label={`${label}: ${data.map(d => `${fmt(d.day)} ${d.v}`).join(', ')}`}>
        {data.map(d => <div key={d.day} style={{ height: `${(d.v / max) * 100}%` }} title={`${fmt(d.day)}: ${d.v.toLocaleString()}`} />)}
      </div>
      <div className="bars-x"><span>{data[0] && fmt(data[0].day)}</span><span>{peak ? `Peak ${peak.toLocaleString()}` : 'No data yet'}</span><span>{data.at(-1) && fmt(data.at(-1)!.day)}</span></div>
    </figure>
  );
}
