import { esc } from './util';
/** Cleans a brief as it's posted on WhatsApp:
 *  - the 🚨 title line is removed, and its date and "Morning/Afternoon" become the brief's time
 *  - everything from the 🗞️ Sources line down (sources, "Compiled by", the 📲 promo) is removed
 *  - "- item" lines become bullets, and every * star is removed (no bold)
 *  Safe to run more than once. Used in the browser (paste preview) and on the server. */
export type DayPart = 'morning' | 'afternoon';
export type CleanBrief = { body: string; date: string | null; part: DayPart | null };
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DATE_RE = /(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}),?\s+(\d{4})(?:[,\s]+(?:mon|tues|wednes|thurs|fri|satur|sun)day)?[,\s]*(morning|afternoon|evening|night)?/i;

export function cleanBrief(text: string): CleanBrief {
  let lines = text.replace(/\r/g, '').split('\n');
  let date: string | null = null, part: DayPart | null = null;
  // the title line: 🚨…🚨 or "The Trogon News Brief | …"
  const ti = lines.findIndex((l, i) => i < 6 && (/🚨/.test(l) || /news brief\s*\|/i.test(l)));
  const head = ti >= 0 ? lines[ti] : lines.slice(0, 3).join(' ');
  const m = head.match(DATE_RE);
  if (m) {
    date = `${m[3]}-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    const p = (m[4] || '').toLowerCase();
    part = p === 'morning' ? 'morning' : p ? 'afternoon' : null;
  }
  if (ti >= 0) lines.splice(ti, 1);
  // cut the footer: from the 🗞️ / "Sources:" line to the end
  const fi = lines.findIndex(l => /🗞|^\W*sources\s*:/i.test(l));
  if (fi >= 0) lines = lines.slice(0, fi);
  lines = lines.filter(l => !/📲|check out thetrogon\.com/i.test(l));
  // bullets
  const out = lines.map(l => {
    const b = l.match(/^\s*(?:[-–•●▪◦]|\*(?=\s))\s+(.*)$/);
    return (b ? `• ${b[1].trim()}` : l.trim()).replace(/\*/g, '').replace(/ {2,}/g, ' ');
  });
  const body = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { body, date, part };
}

/** "December 8, 2026, Tuesday Morning", for a brief's date and part of the day. */
export function briefWhen(dateIso: string, part: DayPart | null) {
  const d = new Date(dateIso);
  const day = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Jerusalem' });
  const wd = d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Jerusalem' });
  return part ? `${day}, ${wd} ${part === 'morning' ? 'Morning' : 'Afternoon'}` : day;
}
/** The time stored for sorting: 8:00 for morning, 14:00 for afternoon, Israel time. */
export const PART_TIME: Record<DayPart, string> = { morning: '08:00', afternoon: '14:00' };

/** Formats WhatsApp-style text (*bold*, _italic_, • bullets, blank-line paragraphs) as safe HTML. */
export function briefHtml(text: string) {
  const inline = (s: string) => esc(s)
    .replace(/\*/g, '') // stars are never bold: they're just removed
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

/** Where a brief lives: the briefs page, scrolled to it (briefs no longer have pages of their own). */
export const briefHref = (id: number) => `/briefs?b=${id}#brief-${id}`;
