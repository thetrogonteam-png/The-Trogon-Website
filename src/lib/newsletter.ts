import 'server-only';
import { q, one } from './db';
import { SITE, sectionName } from './config';
import { esc, excerpt } from './util';
import { renderArticle } from './render';
import { emailLayout, sendBatch, type Mail } from './email';
import { pushToAll } from './push';
import { promoteDue } from './posts';
import { standingHtml } from './standing';
import { getSettings } from './settings';

const abs = (h: string) => h.replace(/(src|href)="\/(?!\/)/g, `$1="${SITE.url}/`);

/** Email-safe version of an article: inline styles, absolute URLs, embeds become links. */
export function articleEmailHtml(p: { title: string; subtitle: string; slug: string; section: string; content_html: string; cover_image?: string | null; cover_caption?: string | null; cover_credit?: string | null; published_at?: string | Date | null; issue_number?: number | null }, notes: { intro: string[]; outro: string[] } = { intro: [], outro: [] }) {
  const url = `${SITE.url}/a/${p.slug}`;
  let body = renderArticle(p.content_html).html;
  body = body
    .replace(/<div class="embed">[\s\S]*?<\/div>(<\/div>)?/g, () => `<p><a href="${url}" style="color:#0e6462">View the embedded media on thetrogon.com →</a></p>`)
    .replace(/<blockquote class="twitter-tweet"[\s\S]*?<\/blockquote>/g, '')
    .replace(/ (srcset|sizes|loading|decoding)="[^"]*"/g, '')
    .replace(/<img /g, '<img style="max-width:100%;height:auto;display:block;margin:0 auto;border:1px solid #0e6462;box-sizing:border-box" width="536" ')
    .replace(/<figure[^>]*>/g, '<figure style="margin:24px 0">')
    .replace(/<figcaption>/g, '<figcaption style="font:13px/1.4 Arial,sans-serif;color:#666;margin-top:6px">')
    .replace(/<h2>/g, '<h2 style="font-size:23px;line-height:1.25;margin:28px 0 10px">')
    .replace(/<h3>/g, '<h3 style="font-size:19px;margin:24px 0 8px">')
    // The Trogon layout: Questions & Feedback box and the sign-off
    .replace(/<aside class="qf">([\s\S]*?)<\/aside>/g, (_m, inner) => `<div style="text-align:center;margin:36px 0 10px"><img src="/brand/bird.png" width="110" alt="" style="width:110px;height:auto;display:inline-block"><div style="font:600 11px/1.6 Georgia,serif;letter-spacing:5px;color:#111;margin-top:4px">QUESTIONS<br>&amp;<br>FEEDBACK</div></div>`
      + `<div style="border:2px solid #0e6462;padding:26px 24px 8px;text-align:center">${inner}</div>`)
    .replace(/<aside class="signoff">([\s\S]*?)<\/aside>/g, '<div style="margin-top:26px">$1</div>')
    .replace(/<p>/g, '<p style="margin:0 0 18px">')
    .replace(/<blockquote>/g, '<blockquote style="margin:20px 0;padding-left:16px;border-left:3px solid #0e6462;color:#333">')
    .replace(/<aside class="pullquote">/g, '<aside style="margin:26px 0;padding:14px 0;border-top:2px solid #000;border-bottom:1px solid #ccc;font-size:22px;line-height:1.35">')
    .replace(/<a class="file-card" href="([^"]+)"[\s\S]*?<strong>([\s\S]*?)<\/strong>[\s\S]*?<\/a>/g, '<p><a href="$1" style="color:#0e6462;font-weight:bold">Download: $2</a></p>')
    .replace(/<a (?![^>]*style=)/g, '<a style="color:#0e6462" ');
  const cover = p.cover_image ? `<img src="${p.cover_image}" alt="" style="width:100%;height:auto;display:block;margin:0 0 6px;border:1px solid #0e6462;box-sizing:border-box">`
    + (p.cover_caption ? `<p style="font:italic bold 14px/1.4 Georgia,serif;color:#111;text-align:center;margin:0 0 2px">${esc(p.cover_caption)}</p>` : '')
    + (p.cover_credit ? `<p style="font:10px Georgia,serif;color:#777;text-align:center;margin:0">${esc(p.cover_credit)}</p>` : '') : '';
  const date = p.published_at ? new Date(p.published_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }) : '';
  const box = (lines: string[]) => lines.length ? `<div style="background:#e9f2f1;border-left:3px solid #0e6462;padding:12px 16px 2px;margin:0 0 20px;font-style:italic">${lines.map(l => `<p style="margin:0 0 10px">${l.replace(/<a /g, '<a style="color:#0e6462;font-weight:bold" ')}</p>`).join('')}</div>` : '';
  return abs(`${box(notes.intro)}${date ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-bottom:2px solid #0e6462"><tr><td style="font:bold 14px Georgia,serif;color:#111;padding:0 0 8px 6px">${date}</td><td align="right" style="font:bold 14px Georgia,serif;color:#111;padding:0 6px 8px 0">${p.issue_number ? `Issue #${p.issue_number}` : ''}</td></tr></table>` : ''}
<p style="font:600 13px Arial,sans-serif;color:#0e6462;margin:0 0 8px">${esc(sectionName(p.section))}</p>
<h1 style="font:bold 32px/1.18 Merriweather,Georgia,serif;margin:0 0 10px"><a href="${url}" style="color:#000;text-decoration:none">${esc(p.title)}</a></h1>
${p.subtitle ? `<p style="font-size:20px;line-height:1.4;color:#555;margin:0 0 22px">${esc(p.subtitle)}</p>` : ''}${cover}<div style="border-top:2px solid #0e6462;margin:16px 0 22px"></div>${body}<div style="margin-top:26px"></div>${box(notes.outro)}
<p style="margin:30px 0 0"><a href="${url}" style="display:inline-block;background:#0e6462;color:#fff;text-decoration:none;font:600 15px Arial,sans-serif;padding:12px 22px">Read on thetrogon.com</a></p>`);
}

export async function sendPostEmail(postId: number, opts: { testTo?: string } = {}) {
  const p = await one<any>(`SELECT * FROM posts WHERE id=$1`, [postId]);
  if (!p) throw new Error('Post not found');
  const st = await getSettings();
  const html = articleEmailHtml(p, { intro: standingHtml(st.articleIntro), outro: standingHtml(st.articleOutro) });
  const subject = opts.testTo ? `[Test] ${p.title}` : p.title;
  const recipients = opts.testTo
    ? [{ email: opts.testTo, unsubscribe_token: 'test' }]
    : await q<{ email: string; unsubscribe_token: string }>(
      `SELECT email, unsubscribe_token FROM users u WHERE NOT banned AND
        (email_pref='all' OR (email_pref='following' AND EXISTS (SELECT 1 FROM follows f WHERE f.user_id=u.id AND (f.section=$1 OR f.section = ANY($2::text[])))))`, [p.section, p.extra_sections ?? []]);
  const log = opts.testTo ? null : await one<{ id: number }>(`INSERT INTO email_sends (post_id, subject, recipients) VALUES ($1,$2,$3) RETURNING id`, [p.id, subject, recipients.length]);
  let sent = 0, failed = 0;
  for (let i = 0; i < recipients.length; i += 100) {
    const batch: Mail[] = recipients.slice(i, i + 100).map(r => {
      const unsub = `${SITE.url}/unsubscribe?t=${r.unsubscribe_token}`;
      return {
        to: r.email, subject,
        html: emailLayout(html, `You're receiving this because you subscribe to The Trogon. <a href="${SITE.url}/account" style="color:#666">Email preferences</a> · <a href="${unsub}" style="color:#666">Unsubscribe</a>`),
        text: `${p.title}\n${p.subtitle || ''}\n\n${excerpt(p.content_html, 600)}\n\nRead it: ${SITE.url}/a/${p.slug}\n\nUnsubscribe: ${unsub}`,
        headers: { 'List-Unsubscribe': `<${SITE.url}/api/unsubscribe?t=${r.unsubscribe_token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      };
    });
    const r = await sendBatch(batch); sent += r.ok; failed += r.failed;
    if (log) await q(`UPDATE email_sends SET sent=$2, failed=$3 WHERE id=$1`, [log.id, sent, failed]);
  }
  if (log) await q(`UPDATE email_sends SET finished_at=now() WHERE id=$1`, [log.id]);
  return { recipients: recipients.length, sent, failed };
}

let running = false;
/**
 * Background work: publish scheduled posts, then send any pending email/push.
 * Triggered right after publishing, when a page view publishes a due post, and by /api/cron
 * (a GitHub Actions timer every 10 minutes, plus Vercel's daily cron). Each post is "claimed"
 * with an atomic UPDATE, so overlapping runs can never send the same newsletter twice.
 */
export async function runJobs() {
  if (running) return { skipped: true };
  running = true;
  try {
    const promoted = await promoteDue(true);
    const emailDue = await q<{ id: number }>(`UPDATE posts SET email_sent_at=now() WHERE status='published' AND send_email AND email_sent_at IS NULL
      AND source='editor' AND published_at > now() - interval '2 days'
      AND (display_date IS NULL OR display_date >= (now() AT TIME ZONE 'America/New_York')::date) RETURNING id`);
    for (const p of emailDue) await sendPostEmail(p.id).catch(e => console.error('[jobs] email failed', p.id, e));
    const pushDue = await q<{ id: number; title: string; subtitle: string; slug: string; section: string }>(`UPDATE posts SET push_sent_at=now()
      WHERE status='published' AND send_push AND push_sent_at IS NULL AND source='editor' AND published_at > now() - interval '2 days'
      AND (display_date IS NULL OR display_date >= (now() AT TIME ZONE 'America/New_York')::date) RETURNING id, title, subtitle, slug, section`);
    for (const p of pushDue) await pushToAll({ title: p.title, body: p.subtitle || sectionName(p.section), url: `/a/${p.slug}` }).catch(e => console.error('[jobs] push failed', e));
    return { promoted: promoted.length, emailed: emailDue.length, pushed: pushDue.length };
  } finally { running = false; }
}
