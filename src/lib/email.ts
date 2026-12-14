import 'server-only';
import { SITE } from './config';
import { esc } from './util';
import { standingHtml, fillName } from './standing';

export type Mail = { to: string; subject: string; html: string; text?: string; headers?: Record<string, string> };
const FROM = () => process.env.EMAIL_FROM || 'The Trogon <news@thetrogon.com>';
export const emailConfigured = () => !!process.env.RESEND_API_KEY;

/** Sends up to 100 emails per call via Resend's batch API. Falls back to logging when not configured. */
export async function sendBatch(mails: Mail[]): Promise<{ ok: number; failed: number; error?: string }> {
  if (!mails.length) return { ok: 0, failed: 0 };
  if (!emailConfigured()) {
    for (const m of mails) console.log(`[email:dev] to=${m.to} subject="${m.subject}"\n${m.text || ''}`);
    return { ok: mails.length, failed: 0 };
  }
  const body = mails.map(m => ({
    from: FROM(), to: [m.to], subject: m.subject, html: m.html, text: m.text,
    reply_to: process.env.EMAIL_REPLY_TO || undefined, headers: m.headers,
  }));
  let error = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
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
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head>
<body style="margin:0;background:#f4f5f5;padding:24px 0;font-family:'Roboto Slab',Georgia,'Times New Roman',serif;color:#1d1d1d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff">
<tr><td style="padding:28px 32px 18px;text-align:center;border-bottom:2px solid #0e6462"><a href="${SITE.url}"><img src="${SITE.url}/brand/logo.png" width="220" alt="The Trogon" style="display:inline-block;width:220px;height:auto;border:0"></a></td></tr>
<tr><td style="padding:28px 32px 8px;font-size:18px;line-height:1.6">${inner}</td></tr>
<tr><td style="padding:20px 32px 28px;border-top:1px solid #ddd;font:12px/1.5 Arial,sans-serif;color:#666">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

/** The welcome email for someone who signed up themselves (never for people added or imported in the dashboard). */
export function welcomeEmail(w: { subject: string; heading: string; body: string }, name?: string | null) {
  const heading = fillName(w.heading, name), body = fillName(w.body, name);
  const paras = standingHtml(body).map(p => `<p style="margin:0 0 14px">${p}</p>`).join('');
  return {
    subject: fillName(w.subject, name),
    html: emailLayout(`<h1 style="font-size:26px;margin:0 0 14px">${esc(heading)}</h1>${paras}
<p style="margin:22px 0 6px"><a href="${SITE.url}" style="display:inline-block;background:#0e6462;color:#fff;text-decoration:none;font:600 16px Arial,sans-serif;padding:13px 26px">Start reading</a></p>`),
    text: `${heading}\n\n${body.split(/\r?\n/).filter(l => l.trim()).join('\n\n').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')}\n\nStart reading: ${SITE.url}\n`,
  };
}

export function loginEmail(link: string, purpose: 'login' | 'reset' | 'welcome') {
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
