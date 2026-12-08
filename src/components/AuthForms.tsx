'use client';
import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import Link from 'next/link';
import { signInWithPassword, sendSignInLink, requestPasswordReset, resetPassword, updateAccount, setPassword, type FormState } from '@/app/actions';

function Submit({ children, wide = true }: { children: React.ReactNode; wide?: boolean }) {
  const { pending } = useFormStatus();
  return <button className={wide ? 'btn wide' : 'btn'} disabled={pending}>{pending ? 'One moment…' : children}</button>;
}
const Msg = ({ s }: { s: FormState }) => s?.error ? <div className="notice err" role="alert">{s.error}</div> : s?.message ? <div className="notice" role="status">{s.message}</div> : null;

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<'link' | 'password'>('link');
  const [pw, pwAction] = useActionState<FormState, FormData>(signInWithPassword, undefined);
  const [ln, lnAction] = useActionState<FormState, FormData>(sendSignInLink, undefined);
  return (<>
    {mode === 'link' ? (
      <form action={lnAction}>
        <Msg s={ln} />
        <input type="hidden" name="next" value={next} />
        <div className="form-row"><label className="lbl" htmlFor="le">Email address</label><input id="le" className="field" type="email" name="email" required autoComplete="email" autoFocus /></div>
        <Submit>Email me a sign-in link</Submit>
      </form>
    ) : (
      <form action={pwAction}>
        <Msg s={pw} />
        <input type="hidden" name="next" value={next} />
        <div className="form-row"><label className="lbl" htmlFor="pe">Email address</label><input id="pe" className="field" type="email" name="email" required autoComplete="email" autoFocus /></div>
        <div className="form-row"><label className="lbl" htmlFor="pp">Password</label><input id="pp" className="field" type="password" name="password" required autoComplete="current-password" /></div>
        <Submit>Sign in</Submit>
        <p className="alt"><Link href="/forgot">Forgot your password?</Link></p>
      </form>
    )}
    <div className="or">or</div>
    <button type="button" className="btn ghost wide" onClick={() => setMode(m => m === 'link' ? 'password' : 'link')}>
      {mode === 'link' ? 'Sign in with a password' : 'Email me a sign-in link instead'}
    </button>
  </>);
}

export function ForgotForm() {
  const [s, a] = useActionState<FormState, FormData>(requestPasswordReset, undefined);
  return (<form action={a}><Msg s={s} />
    <div className="form-row"><label className="lbl" htmlFor="fe">Email address</label><input id="fe" className="field" type="email" name="email" required autoComplete="email" /></div>
    <Submit>Send reset link</Submit></form>);
}
export function ResetForm({ token }: { token: string }) {
  const [s, a] = useActionState<FormState, FormData>(resetPassword, undefined);
  return (<form action={a}><Msg s={s} /><input type="hidden" name="token" value={token} />
    <div className="form-row"><label className="lbl" htmlFor="np">New password (10+ characters)</label><input id="np" className="field" type="password" name="password" minLength={10} required autoComplete="new-password" /></div>
    <Submit>Save password and sign in</Submit></form>);
}

export function AccountForm({ name, pref, push }: { name: string; pref: string; push: boolean }) {
  const [s, a] = useActionState<FormState, FormData>(updateAccount, undefined);
  return (<form action={a} className="card"><Msg s={s} />
    <div className="form-row"><label className="lbl" htmlFor="an">Name</label><input id="an" className="field" name="name" defaultValue={name} autoComplete="name" /></div>
    <p className="lbl">Email me</p>
    <label className="check"><input type="radio" name="email_pref" value="all" defaultChecked={pref === 'all'} /> <span>Every new article</span></label>
    <label className="check"><input type="radio" name="email_pref" value="following" defaultChecked={pref === 'following'} /> <span>Only articles in sections I follow</span></label>
    <label className="check"><input type="radio" name="email_pref" value="none" defaultChecked={pref === 'none'} /> <span>Nothing (I’ll read on the site)</span></label>
    <label className="check" style={{ marginTop: 14 }}><input type="checkbox" name="push_pref" defaultChecked={push} /> <span>Allow push notifications on devices where I’ve turned them on</span></label>
    <Submit wide={false}>Save preferences</Submit></form>);
}
export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [s, a] = useActionState<FormState, FormData>(setPassword, undefined);
  return (<form action={a} className="card"><Msg s={s} />
    {hasPassword && <div className="form-row"><label className="lbl" htmlFor="cp">Current password</label><input id="cp" className="field" type="password" name="current" required autoComplete="current-password" /></div>}
    <div className="form-row"><label className="lbl" htmlFor="sp">{hasPassword ? 'New password' : 'Password'} (10+ characters)</label><input id="sp" className="field" type="password" name="password" minLength={10} required autoComplete="new-password" /></div>
    <Submit wide={false}>{hasPassword ? 'Change password' : 'Set password'}</Submit></form>);
}
