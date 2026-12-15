import 'server-only';
import { SITE } from './config';
import { esc } from './util';
import { standingHtml, fillName } from './standing';

export type Mail = { to: string; subject: string; html: string; text?: string; headers?: Record<string, string> };
const FROM = () => process.env.EMAIL_FROM || 'The Trogon <newsletter@thetrogon.com>';
export const emailConfigured = () => !!process.env.RESEND_API_KEY;

/** Sends up to 100 emails per call via Resend's batch API. Falls back to logging when not configured. */
/** idemKey: if a retry repeats a batch Resend already accepted, Resend drops the repeat instead of sending twice. */
export async function sendBatch(mails: Mail[], idemKey?: string): Promise<{ ok: number; failed: number; error?: string }> {
  if (!mails.length) return { ok: 0, failed: 0 };
  if (!emailConfigured()) {
    for (const m of mails) console.log(`[email:dev] to=${m.to} subject="${m.subject}"\n${m.text || ''}`);
    // local testing: EMAIL_DUMP_DIR saves each email's HTML so it can be checked in a browser
    if (process.env.EMAIL_DUMP_DIR) { const fs = await import('node:fs/promises'); for (const m of mails) await fs.writeFile(`${process.env.EMAIL_DUMP_DIR}/${Date.now()}-${m.to}.html`, m.html || ''); }
    return { ok: mails.length, failed: 0 };
  }
  const body = mails.map(m => ({
    from: FROM(), to: [m.to], subject: m.subject, html: m.html, text: m.text,
    reply_to: process.env.EMAIL_REPLY_TO || undefined, headers: m.headers,
  }));
  let error = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', ...(idemKey ? { 'Idempotency-Key': idemKey } : {}) },
      body: JSON.stringify(body),
    }).catch(e => ({ ok: false, status: 0, text: async () => String(e) }) as any);
    if (r.ok) return { ok: mails.length, failed: 0 };
    if (r.status === 429 || r.status >= 500 || r.status === 0) { await new Promise(res => setTimeout(res, 1500 * (attempt + 1))); continue; }
    error = `${r.status}: ${await r.text()}`; console.error('[email] batch failed', error);
    break;
  }
  return { ok: 0, failed: mails.length, error: error || 'Resend did not answer.' };
}
export const sendOne = (m: Mail) => sendBatch([m]);

/** Shared email frame: logo, content, footer. */
export function emailLayout(inner: string, footer = '') {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light">
<style>
/* phones: the same layout every time, sized for the screen (Gmail, Apple Mail and others read this) */
@media only screen and (max-width: 620px) {
  .tg-pad { padding-left: 18px !important; padding-right: 18px !important; }
  .tg-body { font-size: 16px !important; }
  .tg-body h1, .tg-h1 { font-size: 26px !important; line-height: 1.22 !important; }
  .tg-body h2 { font-size: 20px !important; }
  .tg-logo { width: 180px !important; }
}
</style></head>
<body style="margin:0;background:#f4f5f5;padding:24px 0;font-family:'Roboto Slab',Georgia,'Times New Roman',serif;color:#1d1d1d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff">
<tr><td class="tg-pad" style="padding:28px 32px 18px;text-align:center;border-bottom:2px solid #0e6462"><a href="${SITE.url}"><img class="tg-logo" src="${SITE.url}/brand/logo.png" width="220" alt="The Trogon" style="display:inline-block;width:220px;max-width:100%;height:auto;border:0"></a></td></tr>
<tr><td class="tg-pad tg-body" style="padding:28px 32px 8px;font-size:18px;line-height:1.6;word-wrap:break-word;overflow-wrap:break-word">${inner}</td></tr>
<tr><td class="tg-pad" style="padding:20px 32px 28px;border-top:1px solid #ddd;font:12px/1.5 Arial,sans-serif;color:#666">${footer}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}

/** The welcome email for someone who makes an account (never for people added or imported in the dashboard).
 *  Laid out like an article email: date line, heading with the teal divider, the message, then the newest articles. */
export function welcomeEmail(w: { subject: string; heading: string; body: string }, name?: string | null, latest: { title: string; subtitle: string; slug: string; section: string }[] = []) {
  const heading = fillName(w.heading, name), body = fillName(w.body, name);
  const paras = standingHtml(body).map(p => `<p style="margin:0 0 18px">${p.replace(/<a /g, '<a style="color:#0e6462" ')}</p>`).join('');
  const date = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Jerusalem' });
  const list = latest.length ? `<div style="margin:34px 0 0;border-top:2px solid #0e6462;padding-top:18px">
<p style="font:600 13px Arial,sans-serif;color:#0e6462;letter-spacing:.04em;text-transform:uppercase;margin:0 0 14px">Latest from The Trogon</p>
${latest.map(a => `<div style="margin:0 0 18px"><a href="${SITE.url}/a/${a.slug}" style="font:bold 20px/1.3 Merriweather,Georgia,serif;color:#000;text-decoration:none">${esc(a.title)}</a>${a.subtitle ? `<p style="margin:4px 0 0;font-size:16px;line-height:1.45;color:#555">${esc(a.subtitle)}</p>` : ''}</div>`).join('')}</div>` : '';
  return {
    subject: fillName(w.subject, name),
    html: emailLayout(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-bottom:2px solid #0e6462"><tr><td style="font:bold 14px Georgia,serif;color:#111;padding:0 0 8px 6px">${date}</td><td style="font:bold 14px Georgia,serif;color:#111;padding:0 6px 8px 0;text-align:right">Welcome</td></tr></table>
<h1 style="font:bold 32px/1.18 Merriweather,Georgia,serif;margin:0 0 10px;color:#000">${esc(heading)}</h1>
<div style="border-top:2px solid #0e6462;margin:16px 0 22px"></div>${paras}${list}
<p style="margin:30px 0 0"><a href="${SITE.url}" style="display:inline-block;background:#0e6462;color:#fff;text-decoration:none;font:600 15px Arial,sans-serif;padding:12px 22px">Start reading</a></p>`),
    text: `${heading}\n\n${body.split(/\r?\n/).filter(l => l.trim()).join('\n\n').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')}${latest.length ? `\n\nLatest from The Trogon:\n${latest.map(a => `- ${a.title}: ${SITE.url}/a/${a.slug}`).join('\n')}` : ''}\n\nStart reading: ${SITE.url}\n`,
  };
}

export function loginEmail(link: string, purpose: 'login' | 'reset' | 'welcome' | 'finish') {
  if (purpose === 'finish') return { // someone on the email list asked to set a password: it finishes making their account
    subject: 'Finish setting up your Trogon account',
    html: emailLayout(`<h1 style="font-size:26px;margin:0 0 12px">Finish setting up your account</h1><p style="margin:0 0 22px">Choose a password to finish setting up your Trogon account. The link expires in an hour.</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#0e6462;color:#fff;text-decoration:none;font:600 16px Arial,sans-serif;padding:13px 26px">Choose a password</a></p>
<p style="font:13px Arial,sans-serif;color:#666">If you didn't ask for this, you can ignore this email.</p>`),
    text: `Finish setting up your account\n\nChoose a password to finish setting up your Trogon account. The link expires in an hour.\n\n${link}\n`,
  };
  const title = purpose === 'reset' ? 'Set your password' : purpose === 'welcome' ? 'Welcome to The Trogon' : 'Sign in to The Trogon';
  const lead = purpose === 'reset' ? 'Use the button below to choose a new password. The link expires in an hour.'
    : purpose === 'welcome' ? 'Welcome to The Trogon. You can now read the full archive, and new articles will arrive in this inbox. Please confirm your email address.'
    : 'Use the button below to sign in. The link expires in 30 minutes and works once.';
  const cta = purpose === 'reset' ? 'Choose a password' : purpose === 'welcome' ? 'Confirm my email' : 'Sign in';
  return {
    subject: title,
    html: emailLayout(`<h1 style="font-size:26px;margin:0 0 12px">${title}</h1><p style="margin:0 0 22px">${lead}</p>
<p><a href="${esc(link)}" style="display:inline-block;background:#0e6462;color:#fff;text-decoration:none;font:600 16px Arial,sans-serif;padding:13px 26px">${cta}</a></p>
<p style="font:13px Arial,sans-serif;color:#666">If you didn't ask for this, you can ignore this email.</p>`),
    text: `${title}\n\n${lead}\n\n${link}\n`,
  };
}
