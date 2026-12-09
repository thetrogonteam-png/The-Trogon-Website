import 'server-only';
import sanitizeHtml from 'sanitize-html';
import { esc } from './util';
import { isOwnMedia } from './storage';

/** Sanitizes editor/imported HTML before it is stored. */
export function cleanHtml(html: string) {
  return sanitizeHtml(html || '', {
    allowedTags: ['p', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li', 'blockquote', 'hr', 'br',
      'figure', 'img', 'figcaption', 'aside', 'sup', 'sub', 'div', 'code', 'pre', 'mark', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'title'],
      figure: ['class', 'data-size'],
      aside: ['class'],
      sup: ['class', 'data-note'],
      div: ['class', 'data-embed', 'data-url', 'data-file', 'data-name', 'data-size'],
      ol: ['start'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'],
    },
    allowedClasses: { figure: ['fig', 'gallery', 'fig-normal', 'fig-wide', 'fig-full', 'page'], aside: ['pullquote', 'qf', 'signoff'], sup: ['fn'], div: ['embed', 'file'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    allowProtocolRelative: false,
    transformTags: {
      a: (tag, attribs) => {
        const ext = /^https?:/i.test(attribs.href || '');
        return { tagName: 'a', attribs: { ...attribs, ...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {}) } };
      },
      b: 'strong', i: 'em',
    },
  });
}

/* ---------- Embeds ---------- */
function embedFor(rawUrl: string): string {
  let u: URL;
  try { u = new URL(rawUrl); } catch { return ''; }
  const host = u.hostname.replace(/^www\./, '');
  const frame = (src: string, ratio = '56.25%', title = 'Embedded media') =>
    `<div class="embed-frame" style="padding-top:${ratio}"><iframe src="${esc(src)}" title="${title}" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture"></iframe></div>`;
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    const id = host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop();
    if (id && /^[\w-]{6,20}$/.test(id)) return frame(`https://www.youtube-nocookie.com/embed/${id}`, '56.25%', 'YouTube video');
  }
  if (host === 'vimeo.com') { const id = u.pathname.split('/').filter(Boolean)[0]; if (/^\d+$/.test(id || '')) return frame(`https://player.vimeo.com/video/${id}`, '56.25%', 'Vimeo video'); }
  if (host === 'x.com' || host === 'twitter.com') {
    if (/\/status\/\d+/.test(u.pathname)) {
      const href = `https://twitter.com${u.pathname}`;
      return `<blockquote class="twitter-tweet" data-dnt="true"><a href="${esc(href)}">View post on X</a></blockquote>`;
    }
  }
  if (host === 'datawrapper.dwcdn.net') return frame(u.toString(), '66%', 'Chart');
  if (host === 'public.flourish.studio') { const m = u.pathname.match(/\/(visualisation|story)\/(\d+)/); if (m) return frame(`https://flo.uri.sh/${m[1]}/${m[2]}/embed`, '66%', 'Chart'); }
  if ((host === 'google.com' || host === 'maps.google.com') && u.pathname.startsWith('/maps/embed')) return frame(u.toString(), '66%', 'Map');
  if (host === 'open.spotify.com') return `<iframe class="embed-spotify" src="https://open.spotify.com/embed${esc(u.pathname)}" loading="lazy" title="Spotify"></iframe>`;
  return `<a class="embed-link" href="${esc(u.toString())}" target="_blank" rel="noopener noreferrer"><span>${esc(host)}</span>${esc(u.toString())}</a>`;
}

/** Turns stored HTML into display HTML: embeds, file cards, numbered footnotes, responsive images. */
export function renderArticle(html: string) {
  // Sign-offs typed into older articles are dropped: every article now gets the closing note from Settings.
  let out = html.replace(/<aside class="signoff">[\s\S]*?<\/aside>/g, '');
  let hasTweet = false;
  const attr = (attrs: string, k: string) => (attrs.match(new RegExp(`${k}="([^"]*)"`))?.[1] || '').replace(/&amp;/g, '&');
  out = out.replace(/<div class="embed"([^>]*)><\/div>/g, (_m, attrs) => {
    const h = embedFor(attr(attrs, 'data-url')); if (h.includes('twitter-tweet')) hasTweet = true;
    return h ? `<div class="embed">${h}</div>` : '';
  });
  out = out.replace(/<div class="file"([^>]*)><\/div>/g, (_m, attrs) => {
    const url = attr(attrs, 'data-url'); if (!/^(https?:\/\/|\/media\/)/.test(url)) return '';
    return `<a class="file-card" href="${esc(url)}" target="_blank" rel="noopener"><span class="file-ico" aria-hidden="true">PDF</span><span><strong>${esc(attr(attrs, 'data-name') || 'Download file')}</strong><small>${esc(attr(attrs, 'data-size') || 'Download')}</small></span></a>`;
  });
  // Footnotes
  const notes: string[] = [];
  out = out.replace(/<sup class="fn" data-note="([^"]*)">[\s\S]*?<\/sup>/g, (_m, note) => {
    notes.push(note); const n = notes.length;
    return `<sup class="fnref"><a href="#fn-${n}" id="fnref-${n}" aria-describedby="footnotes-label">${n}</a></sup>`;
  });
  if (notes.length) {
    out += `<section class="footnotes" aria-labelledby="footnotes-label"><h2 id="footnotes-label">Notes</h2><ol>${notes
      .map((t, i) => `<li id="fn-${i + 1}">${linkify(t)} <a href="#fnref-${i + 1}" aria-label="Back to text">↩</a></li>`).join('')}</ol></section>`;
  }
  // Responsive local images
  out = out.replace(/<img src="([^"]+?)\.webp"/g, (m, base) => isOwnMedia(base) && !base.endsWith('-800')
    ? `<img loading="lazy" decoding="async" src="${base}.webp" srcset="${base}-800.webp 800w, ${base}.webp 2000w" sizes="(max-width: 760px) 100vw, 720px"` : m);
  out = out.replace(/<img (?!loading)/g, '<img loading="lazy" decoding="async" ');
  return { html: out, hasTweet };
}
const linkify = (escapedText: string) => escapedText.replace(/(https?:\/\/[^\s<"]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');

/** What a locked reader sees before the wall: the first few text blocks, at most one image,
 *  and never more than one page of a scanned (imported) article. Attachments are never included. */
export function previewBlocks(html: string, n = 3) {
  const blocks: string[] = [];
  let depth = 0, start = 0, text = 0, figs = 0;
  const re = /<(\/?)([a-z0-9]+)\b[^>]*?(\/?)>/gi;
  const voids = new Set(['br', 'hr', 'img']);
  const take = (b: string) => {
    if (/class="file"/.test(b)) return true;
    const isFig = /^<figure/.test(b.trim());
    if (isFig) { if (figs >= 1) return false; figs++; blocks.push(b); return !/class="[^"]*\bpage\b/.test(b); }
    if (b.replace(/<[^>]+>/g, '').trim()) { blocks.push(b); text++; }
    return text < n;
  };
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, close, tag, selfClose] = m;
    if (voids.has(tag.toLowerCase()) || selfClose) { if (depth === 0) { const b = html.slice(start, re.lastIndex); start = re.lastIndex; if (!take(b)) break; } continue; }
    if (close) { depth--; if (depth === 0) { const b = html.slice(start, re.lastIndex); start = re.lastIndex; if (!take(b)) break; } }
    else depth++;
  }
  return blocks.join('');
}
