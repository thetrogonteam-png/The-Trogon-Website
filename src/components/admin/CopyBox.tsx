'use client';
import { useState } from 'react';
export function CopyBox({ value, secret, multiline }: { value: string; secret?: boolean; multiline?: boolean }) {
  const [show, setShow] = useState(!secret);
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      {multiline ? <pre style={{ flex: 1, margin: 0, background: 'var(--a-bg)', border: '1px solid var(--a-line)', borderRadius: 7, padding: 12, fontSize: 12.5, overflowX: 'auto' }}>{value}</pre>
        : <code style={{ flex: 1, background: 'var(--a-bg)', border: '1px solid var(--a-line)', borderRadius: 7, padding: '9px 12px', fontSize: 13, wordBreak: 'break-all' }}>{show ? value : '•'.repeat(28)}</code>}
      {secret && <button type="button" className="abtn" onClick={() => setShow(s => !s)}>{show ? 'Hide' : 'Show'}</button>}
      <button type="button" className="abtn" onClick={async () => { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy'}</button>
    </div>
  );
}
