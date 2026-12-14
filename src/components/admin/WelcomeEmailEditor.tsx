'use client';
import { useActionState, useState } from 'react';
import { testWelcomeEmail } from '@/app/admin/actions';
import { standingHtml, fillName } from '@/lib/standing';

/** Dashboard → Accounts: edit the welcome email new sign-ups get, with a live preview. */
export function WelcomeEmailEditor({ action, subject, heading, body, saved, emailReady = true, latest = [] }: {
  action: (fd: FormData) => Promise<void>; subject: string; heading: string; body: string; saved?: boolean; emailReady?: boolean;
  latest?: { title: string; subtitle: string; slug: string }[];
}) {
  const [s, setS] = useState(subject), [h, setH] = useState(heading), [b, setB] = useState(body);
  const [who, setWho] = useState('Sarah Cohen');
  const paras = standingHtml(fillName(b, who));
  const [testMsg, testAction, testing] = useActionState(testWelcomeEmail, '');
  return (
    <section className="panel welcome-ed" id="welcome">
      <h2>Welcome email</h2>
      <p className="help">Sent once to people who sign up on the site. People you add here or import are <strong>not</strong> emailed.</p>
      {!emailReady && <div className="notice warn"><strong>Email sending isn’t connected yet,</strong> so no welcome emails are going out. Add your Resend key (RESEND_API_KEY) in Vercel to turn it on. Settings shows the status under “Connections”.</div>}
      {saved && <div className="notice">Welcome email saved.</div>}
      <div className="welcome-grid">
        <form action={action}>
          <div className="form-row"><label className="lbl" htmlFor="ws">Subject line</label><input id="ws" className="field" name="welcomeSubject" value={s} onChange={e => setS(e.target.value)} maxLength={200} required /></div>
          <div className="form-row"><label className="lbl" htmlFor="wh">Heading</label><input id="wh" className="field" name="welcomeHeading" value={h} onChange={e => setH(e.target.value)} maxLength={200} required /></div>
          <div className="form-row"><label className="lbl" htmlFor="wb">Message</label><textarea id="wb" className="field" name="welcomeBody" rows={10} value={b} onChange={e => setB(e.target.value)} maxLength={5000} required />
            <p className="help">One paragraph per line. <code>**bold**</code>, <code>[link text](https://…)</code>, and email addresses become links. <code>{'{name}'}</code> becomes the reader’s first name (or “there” if they didn’t give one). The email is laid out like an article, and ends with your three newest articles and a <strong>Start reading</strong> button.</p></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="abtn primary">Save welcome email</button>
            <button className="abtn" formAction={testAction} disabled={testing}>{testing ? 'Sending…' : 'Send me a test'}</button>
            <button className="abtn" name="reset" value="1" formNoValidate onClick={e => { if (!confirm('Go back to the original welcome email?')) e.preventDefault(); }}>Reset to original</button>
          </div>
          {testMsg && <div className={`notice ${testMsg.startsWith('Sent') ? '' : 'warn'}`} role="status" style={{ marginTop: 10 }}>{testMsg}</div>}
        </form>
        <div>
          <div className="welcome-prev-bar"><span>Preview</span>
            <label>Reader’s name <input className="field" value={who} onChange={e => setWho(e.target.value)} placeholder="(none)" /></label></div>
          <div className="welcome-prev" aria-label="Email preview">
            <div className="wp-subject"><span>Subject:</span> {fillName(s, who)}</div>
            <div className="wp-mail">
              <div className="wp-logo"><img src="/brand/logo.png" alt="The Trogon" /></div>
              <div className="wp-body">
                <div className="wp-date"><span>{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span><span>Welcome</span></div>
                <h1>{fillName(h, who)}</h1>
                <div className="wp-rule" />
                {paras.map((p, i) => <p key={i} dangerouslySetInnerHTML={{ __html: p }} />)}
                {latest.length > 0 && <div className="wp-latest"><div className="wp-kicker">Latest from The Trogon</div>
                  {latest.map(a => <div key={a.slug} className="wp-item"><strong>{a.title}</strong>{a.subtitle && <span>{a.subtitle}</span>}</div>)}</div>}
                <p><span className="wp-btn">Start reading</span></p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
