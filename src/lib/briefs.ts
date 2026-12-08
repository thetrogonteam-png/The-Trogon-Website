import 'server-only';
import { q, one } from './db';
import { esc } from './util';

export type Brief = { id: number; title: string; body: string; published_at: string; source: string };
export const latestBriefs = (n = 8, offset = 0) => q<Brief>(`SELECT * FROM briefs ORDER BY published_at DESC LIMIT $1 OFFSET $2`, [n, offset]);
export const briefById = (id: number) => one<Brief>(`SELECT * FROM briefs WHERE id=$1`, [id]);
export const countBriefs = async () => Number((await one<{ n: string }>(`SELECT count(*) n FROM briefs`))?.n || 0);

/** Formats WhatsApp-style text (*bold*, _italic_, • bullets, blank-line paragraphs) as safe HTML. */
export function briefHtml(text: string) {
  const inline = (s: string) => esc(s)
    .replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>')
    .replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,;:!?])/g, '$1<em>$2</em>')
    .replace(/~([^~\n]+)~/g, '<s>$1</s>')
    .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  const out: string[] = []; let list: string[] = [];
  const flush = () => { if (list.length) { out.push(`<ul>${list.map(l => `<li>${l}</li>`).join('')}</ul>`); list = []; } };
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    for (const line of block.split('\n')) {
      const m = line.match(/^\s*(?:[•●▪◦\-–*]|\d+[.)])\s+(.*)$/);
      if (m) list.push(inline(m[1]));
      else if (line.trim()) { flush(); out.push(`<p>${inline(line.trim())}</p>`); }
    }
    flush();
  }
  return out.join('');
}
