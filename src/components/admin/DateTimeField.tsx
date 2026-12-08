'use client';
import { useEffect, useState } from 'react';
/** A date/time picker in your own time zone; submits an exact timestamp (ISO) in a hidden field. */
export function DateTimeField({ name, iso, id }: { name: string; iso?: string | null; id?: string }) {
  const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [v, setV] = useState('');
  useEffect(() => { if (iso) setV(toLocal(new Date(iso))); }, [iso]);
  return (<>
    <input id={id} className="field" type="datetime-local" value={v} onChange={e => setV(e.target.value)} />
    <input type="hidden" name={name} value={v ? new Date(v).toISOString() : ''} />
  </>);
}
