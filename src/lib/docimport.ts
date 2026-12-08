import 'server-only';
import mammoth from 'mammoth';
import { cleanHtml } from './render';
import { saveImage } from './uploads';

const shiftHeadings = (h: string) => h.replace(/<(\/?)h3\b/g, '<$1h4').replace(/<(\/?)h2\b/g, '<$1h3').replace(/<(\/?)h1\b/g, '<$1h2');
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function localizeImages(html: string) {
  const srcs = [...new Set([...html.matchAll(/<img[^>]+src="(https:\/\/[^"]+)"/g)].map(m => m[1]))];
  for (const src of srcs) {
    try {
      const r = await fetch(decode(src), { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) continue;
      const saved = await saveImage(Buffer.from(await r.arrayBuffer()));
      html = html.split(src).join(saved.url);
    } catch { /* keep the remote image if it can't be downloaded */ }
  }
  return html;
}

/** Google Docs: works for docs shared as "Anyone with the link can view". */
export async function importGoogleDoc(url: string) {
  const id = url.match(/\/document\/d\/([\w-]{20,})/)?.[1];
  if (!id) throw new Error('That doesn’t look like a Google Docs link.');
  const r = await fetch(`https://docs.google.com/document/d/${id}/export?format=html`, { redirect: 'follow', signal: AbortSignal.timeout(30_000) });
  const raw = await r.text();
  if (!r.ok || !/doc-content/.test(raw)) throw new Error('Couldn’t open that doc. In Google Docs, click Share → General access → “Anyone with the link”, then try again. (Or use File → Download → .docx and import the Word file.)');
  const css = raw.match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] || '';
  const bold = new Set<string>(), italic = new Set<string>();
  for (const m of css.matchAll(/\.(c\d+)\{([^}]*)\}/g)) {
    if (/font-weight:\s*(700|bold)/.test(m[2])) bold.add(m[1]);
    if (/font-style:\s*italic/.test(m[2])) italic.add(m[1]);
  }
  let body = raw.match(/<body[^>]*>([\s\S]*)<\/body>/)?.[1] || '';
  let title = '';
  body = body.replace(/<p[^>]*class="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/p>/, (_m, t) => { title = decode(t.replace(/<[^>]+>/g, '')).trim(); return ''; });
  body = body.replace(/<p[^>]*class="[^"]*\bsubtitle\b[^"]*"[^>]*>([\s\S]*?)<\/p>/, (_m, t) => `<p><em>${t.replace(/<[^>]+>/g, '')}</em></p>`);
  body = body.replace(/<span class="([^"]*)"[^>]*>([\s\S]*?)<\/span>/g, (_m, cls: string, inner: string) => {
    const c = cls.split(/\s+/); let out = inner;
    if (c.some(x => italic.has(x))) out = `<em>${out}</em>`;
    if (c.some(x => bold.has(x))) out = `<strong>${out}</strong>`;
    return out;
  });
  body = body.replace(/href="https:\/\/www\.google\.com\/url\?q=([^"&]+)[^"]*"/g, (_m, u) => `href="${decodeURIComponent(decode(u))}"`);
  body = body.replace(/<sup><a href="#ftnt\d+"[^>]*>\[(\d+)\]<\/a><\/sup>/g, '<sup>[$1]</sup>');
  body = await localizeImages(shiftHeadings(body));
  return { title, html: cleanHtml(body).replace(/<p>\s*<\/p>/g, '') };
}

/** Word (.docx), e.g. Google Docs → File → Download → Microsoft Word. */
export async function importDocx(buf: Buffer) {
  const r = await mammoth.convertToHtml({ buffer: buf }, {
    styleMap: ["p[style-name='Title'] => h1.doc-title:fresh", "p[style-name='Subtitle'] => p.doc-subtitle:fresh", "p[style-name='Quote'] => blockquote > p:fresh"],
    convertImage: mammoth.images.imgElement(async img => ({ src: (await saveImage(await img.readAsBuffer())).url })),
  });
  let title = '';
  let html = r.value.replace(/<h1 class="doc-title">([\s\S]*?)<\/h1>/, (_m, t) => { title = decode(t.replace(/<[^>]+>/g, '')).trim(); return ''; });
  html = html.replace(/<p class="doc-subtitle">([\s\S]*?)<\/p>/, '<p><em>$1</em></p>');
  return { title, html: cleanHtml(shiftHeadings(html)).replace(/<p>\s*<\/p>/g, '') };
}
