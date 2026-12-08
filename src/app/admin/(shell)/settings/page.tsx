import { getSettings, briefApiKey } from '@/lib/settings';
import { saveSettings, newBriefKey } from '@/app/admin/actions';
import { emailConfigured } from '@/lib/email';
import { pushConfigured } from '@/lib/push';
import { SITE } from '@/lib/config';
import { CopyBox } from '@/components/admin/CopyBox';

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [s, key, sp] = await Promise.all([getSettings(), briefApiKey(), searchParams]);
  const fromEnv = !!process.env.BRIEF_API_KEY;
  const status = (ok: boolean) => <span className={`pill ${ok ? 'pub' : ''}`}>{ok ? 'Connected' : 'Not set up'}</span>;
  const snippet = `// Add to your brief script, after the brief text is ready:
function postBriefToSite(title, text) {
  UrlFetchApp.fetch('${SITE.url}/api/briefs', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('TROGON_KEY') },
    payload: JSON.stringify({ title: title, body: text }),
    muteHttpExceptions: true,
  });
}`;
  return (<>
    <div className="adm-head"><div><h1>Settings</h1></div></div>
    {sp.saved && <div className="notice">Settings saved.</div>}
    <form action={saveSettings} className="panel">
      <h2>Site</h2>
      <div className="form-row"><label className="lbl" htmlFor="wa">WhatsApp channel link</label><input id="wa" className="field" name="whatsappUrl" defaultValue={s.whatsappUrl} /></div>
      <div className="form-row"><label className="lbl" htmlFor="ce">Contact email (shown in the footer)</label><input id="ce" className="field" name="contactEmail" type="email" defaultValue={s.contactEmail} /></div>
      <div className="form-row"><label className="lbl" htmlFor="bt">Briefs column title</label><input id="bt" className="field" name="briefsTitle" defaultValue={s.briefsTitle} /></div>
      <h2 style={{ marginTop: 24 }}>Paid plans</h2>
      <label className="check"><input type="checkbox" name="paidPlansEnabled" defaultChecked={s.paidPlansEnabled} disabled={!process.env.STRIPE_SECRET_KEY} />
        <span>Turn on paid plans<br /><span className="help">{process.env.STRIPE_SECRET_KEY ? 'Adds a “Paid subscribers only” option to each post and a plans page.' : 'Dormant. Add your Stripe keys to the server first (see README). Everything stays free until then.'}</span></span></label>
      <button className="abtn primary">Save settings</button>
    </form>
    <div className="panel">
      <h2>News Brief script</h2>
      <p className="help" style={{ marginTop: 0 }}>Lets your brief script post each brief to the site automatically. Keep this key secret.</p>
      {key ? <CopyBox value={key} secret /> : <p>No key yet.</p>}
      {!fromEnv && <form action={newBriefKey} style={{ marginTop: 10 }}><button className="abtn">{key ? 'Replace key' : 'Create key'}</button>{key && <span className="help" style={{ marginLeft: 8 }}>Replacing breaks the old key immediately.</span>}</form>}
      <p className="help" style={{ marginTop: 16 }}>In Apps Script, open Project Settings → Script properties, add <code>TROGON_KEY</code> with the key above, then paste this function and call <code>postBriefToSite(title, text)</code> right after the brief is generated:</p>
      <CopyBox value={snippet} multiline />
    </div>
    <div className="panel">
      <h2>Connections</h2>
      <table className="data"><tbody>
        <tr><td>Email sending (Resend)</td><td>{status(emailConfigured())}</td><td className="help">Newsletters and sign-in links. Set RESEND_API_KEY and EMAIL_FROM.</td></tr>
        <tr><td>Push notifications</td><td>{status(pushConfigured())}</td><td className="help">Run <code>npm run vapid:keys</code> and set the VAPID values.</td></tr>
        <tr><td>Analytics (Plausible)</td><td>{status(!!process.env.PLAUSIBLE_DOMAIN)}</td><td className="help">Optional. Built-in stats work without it.</td></tr>
        <tr><td>Stripe</td><td>{status(!!process.env.STRIPE_SECRET_KEY)}</td><td className="help">Only needed if you ever charge.</td></tr>
      </tbody></table>
    </div>
  </>);
}
