export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const slugify = (t: string) => t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'untitled';
export const stripTags = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(strong|em|b|i|u|s|a|span|mark|sub)\b[^>]*>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
export const excerpt = (h: string, n = 200) => { const t = stripTags(h); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; };
export const readingMinutes = (h: string) => Math.max(1, Math.round(stripTags(h).split(' ').length / 230));

const TZ = 'America/New_York';
export const fmtDate = (d: Date | string | null | undefined) => d ? new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: TZ }) : '';
export const fmtShort = (d: Date | string | null | undefined) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ }) : '';
export const fmtDateTime = (d: Date | string | null | undefined) => d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ }) : '';
export const fmtTime = (d: Date | string) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
export function timeAgo(d: Date | string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return fmtShort(d);
}
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

/** Summary from body paragraphs only (skips captions); empty when the article has little text (e.g. page scans). */
export function paragraphExcerpt(h: string, n = 200) {
  const paras = [...h.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => stripTags(m[1])).filter(t => t.split(' ').length > 8);
  const t = paras.join(' ');
  if (t.split(' ').length < 20) return '';
  return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t;
}
