'use client';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import { useRouter } from 'next/navigation';
import { signUp, toggleSave, toggleFollow, addComment, deleteComment, type FormState } from '@/app/actions';

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === 'dark'), []);
  const flip = () => {
    const next = !dark; setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try { localStorage.setItem('theme', next ? 'dark' : 'light'); } catch {}
  };
  return (
    <button className="icon-btn" onClick={flip} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}>
      {dark
        ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>}
    </button>
  );
}

const SIZES = [16, 17.5, 19, 21, 23];
export function TextSize() {
  const [i, setI] = useState(2);
  useEffect(() => { try { const s = Number(localStorage.getItem('textSize')); const k = SIZES.indexOf(s); if (k >= 0) setI(k); } catch {} }, []);
  const set = (k: number) => {
    const n = Math.max(0, Math.min(SIZES.length - 1, k)); setI(n);
    document.documentElement.style.setProperty('--article-size', SIZES[n] + 'px');
    try { localStorage.setItem('textSize', String(SIZES[n])); } catch {}
  };
  return (<>
    <button className="tool" onClick={() => set(i - 1)} disabled={i === 0} aria-label="Smaller text">A−</button>
    <button className="tool" onClick={() => set(i + 1)} disabled={i === SIZES.length - 1} aria-label="Larger text">A+</button>
  </>);
}

function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(t); }, [msg]);
  return [msg ? <div className="toast" role="status">{msg}</div> : null, setMsg] as const;
}

export function SaveButton({ postId, initial, signedIn, next }: { postId: number; initial: boolean; signedIn: boolean; next: string }) {
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const [toast, say] = useToast();
  const router = useRouter();
  return (<>
    <button className="tool" aria-pressed={saved} disabled={pending} onClick={() => {
      if (!signedIn) { router.push(`/signup?next=${encodeURIComponent(next)}`); return; }
      start(async () => { const r = await toggleSave(postId); if ('saved' in r) { setSaved(!!r.saved); say(r.saved ? 'Saved to your list' : 'Removed from saved'); } });
    }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
      {saved ? 'Saved' : 'Save'}
    </button>{toast}
  </>);
}

export function FollowButton({ section, initial, signedIn }: { section: string; initial: boolean; signedIn: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button className={on ? 'btn ghost' : 'btn'} disabled={pending} aria-pressed={on} onClick={() => {
      if (!signedIn) { router.push(`/signup?next=/s/${section}`); return; }
      start(async () => { const r = await toggleFollow(section); if ('following' in r) setOn(!!r.following); });
    }}>{on ? 'Following' : 'Follow'}</button>
  );
}

export function ShareBar({ url, title }: { url: string; title: string }) {
  const [toast, say] = useToast();
  const e = encodeURIComponent;
  const links = [
    { name: 'X', href: `https://twitter.com/intent/tweet?text=${e(title)}&url=${e(url)}` },
    { name: 'WhatsApp', href: `https://wa.me/?text=${e(title + ' ' + url)}` },
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${e(url)}` },
    { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${e(url)}` },
    { name: 'Email', href: `mailto:?subject=${e(title)}&body=${e(url)}` },
  ];
  return (
    <div className="share" aria-label="Share this article">
      <button className="tool" onClick={async () => {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url }); return; } catch {} }
        await navigator.clipboard.writeText(url); say('Link copied');
      }}>Share</button>
      {links.map(l => <a key={l.name} className="tool" href={l.href} target="_blank" rel="noopener noreferrer">{l.name}</a>)}
      {toast}
    </div>
  );
}

/** Privacy-friendly view + read-through tracking. */
export function Tracker({ postId, path }: { postId?: number; path: string }) {
  useEffect(() => {
    const send = (kind: 'view' | 'read') => {
      const body = JSON.stringify({ kind, postId, path, ref: document.referrer });
      if (!navigator.sendBeacon?.('/api/t', new Blob([body], { type: 'application/json' }))) fetch('/api/t', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } });
    };
    send('view');
    if (!postId) return;
    const end = document.getElementById('article-end');
    if (!end) return;
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { send('read'); io.disconnect(); } });
    const t = setTimeout(() => io.observe(end), 15000); // must spend 15s+ on the page to count as read
    return () => { clearTimeout(t); io.disconnect(); };
  }, [postId, path]);
  return null;
}

function Submit({ children, className = 'btn' }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? 'One moment…' : children}</button>;
}

/** Sign-up form: the full page, the box under locked articles, and the home page band. */
export function SignupForm({ next, compact, withName }: { next: string; compact?: boolean; withName?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(signUp, undefined);
  const [show, setShow] = useState(false);
  const id = compact ? 'w' : 'p';
  return (
    <form action={action} className={compact ? 'wall-form' : undefined} noValidate={false}>
      <input type="hidden" name="next" value={next} />
      {state?.error && <div className="notice err" role="alert" style={compact ? { gridColumn: '1 / -1', textAlign: 'left' } : undefined}>{state.error}</div>}
      {withName && <div className="form-row"><label className="lbl" htmlFor={`su-name-${id}`}>Name <span style={{ fontWeight: 400, color: 'var(--muted)' }}>(optional)</span></label><input id={`su-name-${id}`} className="field" name="name" autoComplete="name" /></div>}
      <div className={compact ? undefined : 'form-row'}>
        <label className={compact ? 'sr-only' : 'lbl'} htmlFor={`su-email-${id}`}>Email address</label>
        <input id={`su-email-${id}`} className="field" type="email" name="email" required autoComplete="email" placeholder={compact ? 'Email address' : undefined} />
      </div>
      <div className={compact ? 'pw-wrap' : 'form-row pw-wrap'}>
        <label className={compact ? 'sr-only' : 'lbl'} htmlFor={`su-pw-${id}`}>Password (8+ characters)</label>
        <input id={`su-pw-${id}`} className="field" type={show ? 'text' : 'password'} name="password" required minLength={8} autoComplete="new-password" placeholder={compact ? 'Choose a password' : undefined} />
        <button type="button" className="pw-show" onClick={() => setShow(v => !v)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
      </div>
      <Submit className={compact ? 'btn' : 'btn wide'}>Sign up</Submit>
    </form>
  );
}

export function CommentForm({ postId, parentId, onDone, autoFocus }: { postId: number; parentId?: number; onDone?: () => void; autoFocus?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(addComment, undefined);
  const [key, setKey] = useState(0);
  useEffect(() => { if (state?.ok) { setKey(k => k + 1); onDone?.(); } }, [state, onDone]);
  return (
    <form action={action} key={key} style={{ margin: '0 0 16px' }}>
      <input type="hidden" name="post_id" value={postId} />
      {parentId && <input type="hidden" name="parent_id" value={parentId} />}
      {state?.error && <div className="notice err" role="alert">{state.error}</div>}
      <label className="sr-only" htmlFor={`c-${parentId || 0}`}>Your comment</label>
      <textarea id={`c-${parentId || 0}`} className="field" name="body" required maxLength={4000} placeholder={parentId ? 'Write a reply…' : 'Share your thoughts…'} autoFocus={autoFocus} />
      <div style={{ marginTop: 8, display: 'flex', gap: 8 }}><Submit className="btn small">{parentId ? 'Reply' : 'Post comment'}</Submit>
        {onDone && parentId && <button type="button" className="btn ghost small" onClick={onDone}>Cancel</button>}</div>
    </form>
  );
}

export function CommentActions({ id, postId, canReply, canDelete }: { id: number; postId: number; canReply: boolean; canDelete: boolean }) {
  const [replying, setReplying] = useState(false);
  const [pending, start] = useTransition();
  return (<>
    <div className="comment-actions">
      {canReply && <button onClick={() => setReplying(r => !r)}>Reply</button>}
      {canDelete && <button disabled={pending} onClick={() => { if (confirm('Delete this comment?')) start(() => deleteComment(id)); }}>Delete</button>}
    </div>
    {replying && <div style={{ marginTop: 10 }}><CommentForm postId={postId} parentId={id} autoFocus onDone={() => setReplying(false)} /></div>}
  </>);
}

/* ---------- PWA + push ---------- */
export function PwaRegister() {
  useEffect(() => { if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);
  return null;
}
const b64ToU8 = (b: string) => { const p = '='.repeat((4 - b.length % 4) % 4); const r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
export function PushToggle({ vapidKey }: { vapidKey: string | null }) {
  const [state, setState] = useState<'unsupported' | 'off' | 'on' | 'denied' | 'busy'>('busy');
  useEffect(() => {
    (async () => {
      if (!vapidKey || !('serviceWorker' in navigator) || !('PushManager' in window)) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      const reg = await navigator.serviceWorker.getRegistration();
      setState((await reg?.pushManager.getSubscription()) ? 'on' : 'off');
    })().catch(() => setState('unsupported'));
  }, [vapidKey]);
  const toggle = async () => {
    setState('busy');
    try {
      const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) { await fetch('/api/push', { method: 'DELETE', body: JSON.stringify({ endpoint: existing.endpoint }) }); await existing.unsubscribe(); return setState('off'); }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return setState('denied');
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(vapidKey!) });
      await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) });
      setState('on');
    } catch { setState('off'); }
  };
  if (state === 'unsupported') return <p className="fine">Notifications aren’t available in this browser. On iPhone, add The Trogon to your Home Screen first (Share → Add to Home Screen).</p>;
  if (state === 'denied') return <p className="fine">Notifications are blocked for this site. Allow them in your browser settings to turn them on.</p>;
  return <button className={state === 'on' ? 'btn ghost' : 'btn'} onClick={toggle} disabled={state === 'busy'}>{state === 'on' ? 'Turn off notifications' : 'Notify me about new articles'}</button>;
}

/** "Download PDF": opens the browser's print window, where the print layout matches The Trogon's newsletter pages. */
export function DownloadPdf() {
  return (
    <div className="tr-download">
      <button type="button" className="btn ghost" onClick={() => window.print()}>Download PDF</button>
      <span>Opens your browser’s print window. Choose “Save as PDF” to keep a copy in The Trogon’s print layout.</span>
    </div>
  );
}
