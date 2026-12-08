import 'server-only';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import { parse } from 'csv-parse/sync';
import { q, one } from './db';
import { cleanHtml } from './render';
import { slugify } from './util';
import { saveImage, saveFile } from './uploads';
import { isOwnMedia } from './storage';
import { invalidateFree } from './posts';

type CsvPost = { post_id: string; post_date: string; is_published: string; type: string; title: string; subtitle: string };
export type PreviewPost = { id: string; title: string; subtitle: string; date: string; section: string; images: number; pages: number; files: number; words: number; exists: boolean };

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export function guessSection(title: string) {
  const t = title.toLowerCase();
  if (/first time visiting|welcome|announcement|the trogon is/.test(t)) return 'announcements';
  if (/\b(gulf|saudi|emirat|uae|qatar|egypt|bahrain|oman|abraham accords)\b/.test(t)) return 'gulf-egypt';
  if (/\b(iran|tehran|turkey|ankara|erdogan|khamenei)\b/.test(t)) return 'iran-turkey';
  if (/\b(lebanon|beirut|hezbollah|syria|damascus|iraq|baghdad|levant|brotherhood|r4bia)\b/.test(t)) return 'iraq-lebanon-syria';
  if (/\b(israel|israeli|gaza|west bank|netanyahu|idf|knesset)\b/.test(t)) return 'israel';
  if (/\b(trump|vance|europe|russia|china|washington|biden|nato|west)\b/.test(t)) return 'global-powers';
  return 'israel';
}

async function readZip(buf: Buffer) {
  const zip = await JSZip.loadAsync(buf);
  const postsCsv = zip.file('posts.csv');
  if (!postsCsv) throw new Error('This doesn’t look like a Substack export (posts.csv is missing).');
  const rows: CsvPost[] = parse(await postsCsv.async('string'), { columns: true, skip_empty_lines: true });
  const posts = rows.filter(r => r.is_published === 'true' && r.type === 'newsletter' && r.title?.trim() && !/THEME-PREVIEW/i.test(r.post_id));
  const emailFile = Object.keys(zip.files).find(n => /^email_list.*\.csv$/i.test(n));
  const emails: Record<string, string>[] = emailFile ? parse(await zip.file(emailFile)!.async('string'), { columns: true, skip_empty_lines: true }) : [];
  const html = async (id: string) => (await zip.file(`posts/${id}.html`)?.async('string')) || '';
  return { posts, emails, html };
}

/** Converts Substack's post HTML into The Trogon's article format. Returns remote media URLs to fetch. */
export function convertSubstackHtml(raw: string, title: string) {
  let h = raw;
  // Substack-only promo lines at the top of posts
  h = h.replace(/<p>(?:(?!<\/p>)[\s\S])*?(Thanks for reading|article cut off|head to <a[^>]*>thetrogon\.com)(?:(?!<\/p>)[\s\S])*?<\/p>/gi, '');
  // Masthead block repeated inside some posts: date/issue (h6), rule, and the title again
  // Leading date/issue lines (h6) are dropped; h6 lines right after an image become its caption (below).
  h = h.replace(/^(\s*(<p>\s*<\/p>|<h6[^>]*>[\s\S]*?<\/h6>)\s*)+/, '');
  const t = title.replace(/[^a-z0-9]/gi, '').toLowerCase();
  h = h.replace(/<h1>([\s\S]*?)<\/h1>/, (m, inner) => inner.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, '').replace(/[^a-z0-9]/gi, '').toLowerCase() === t ? '' : m);
  // Images → <figure>
  const media: string[] = [];
  let imgIndex = 0;
  h = h.replace(/<div class="captioned-image-container">([\s\S]*?)<\/figure><\/div>/g, (_m, inner: string) => {
    const first = imgIndex++ === 0;
    const attrs = decode(inner.match(/data-attrs="([^"]+)"/)?.[1] || '{}');
    let a: any = {}; try { a = JSON.parse(attrs); } catch {}
    const src = a.src || inner.match(/<img src="([^"]+)"/)?.[1];
    if (!src) return '';
    // The wide Substack header banner at the top of posts duplicates the site masthead.
    if (first && a.width && a.height && a.width / a.height > 2.2 && h.indexOf('captioned-image-container') < 40) return '';
    media.push(src);
    const isPage = a.width >= 1000 && a.height / a.width > 1.25 && a.height / a.width < 1.36; // letter-size page scans
    const cap = inner.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] || '';
    return `<figure class="fig fig-normal${isPage ? ' page' : ''}"><img src="${src}" alt="${isPage ? `${title}, page` : (a.alt || '').replace(/"/g, '')}">${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
  });
  // File attachments (PDFs) → download cards
  h = h.replace(/<div class="file-embed-wrapper"[\s\S]*?file-embed-details-h1">([^<]*)<\/div><div class="file-embed-details-h2">([^<]*)<\/div>[\s\S]*?href="([^"]+)"[\s\S]*?<\/div><\/div>(<\/div>)?/g, (_m, name, size, href) => {
    media.push(href);
    return `<div class="file" data-url="${href}" data-name="${name.replace(/"/g, '')}" data-size="${size.replace(/∙/g, '·').replace(/"/g, '')}"></div>`;
  });
  h = h.replace(/(<figure class="fig[^"]*">(?:(?!<\/figure>)[\s\S])*?)<\/figure>\s*(?:<p>\s*<\/p>\s*)?<h6[^>]*>([\s\S]*?)<\/h6>/g, (m, fig: string, cap: string) =>
    fig.includes('<figcaption') ? m : `${fig}<figcaption>${cap.replace(/<\/?(em|strong)>/g, '')}</figcaption></figure>`);
  h = h.replace(/^(\s*(<p>\s*<\/p>|<h6[^>]*>[\s\S]*?<\/h6>|<div>\s*<hr>\s*<\/div>|<h1>[\s\S]*?<\/h1>)\s*)+/, (m) => {
    // keep a leading h1 only if it isn't the title
    const h1 = m.match(/<h1>([\s\S]*?)<\/h1>/)?.[1];
    return h1 && h1.replace(/<[^>]+>|&[a-z#0-9]+;|[^a-z0-9]/gi, '').toLowerCase() !== t ? `<h1>${h1}</h1>` : '';
  });
  h = h.replace(/<h6[^>]*>([\s\S]*?)<\/h6>/g, '<p><em>$1</em></p>');
  h = h.replace(/<div>\s*<hr\s*\/?>\s*<\/div>/g, '<hr>');
  h = h.replace(/^(\s*<hr>\s*)+/, '');
  h = h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<button[\s\S]*?<\/button>/g, '');
  h = h.replace(/<(\/?)h1\b/g, '<$1h2');
  h = cleanHtml(h).replace(/<p>\s*<\/p>/g, '').replace(/<div>\s*<\/div>/g, '').trim();
  return { html: h, media };
}

export async function previewSubstack(buf: Buffer) {
  const { posts, emails, html } = await readZip(buf);
  const token = crypto.randomBytes(12).toString('hex');
  await q(`INSERT INTO import_uploads (token, data) VALUES ($1,$2)`, [token, buf]);
  const existing = new Set((await q<{ source_id: string }>(`SELECT source_id FROM posts WHERE source='substack'`)).map(r => r.source_id));
  const out: PreviewPost[] = [];
  for (const p of posts) {
    const conv = convertSubstackHtml(await html(p.post_id), p.title.trim());
    out.push({
      id: p.post_id, title: p.title.trim(), subtitle: p.subtitle || '', date: p.post_date, section: guessSection(p.title),
      images: (conv.html.match(/<img /g) || []).length, pages: (conv.html.match(/class="fig fig-normal page"/g) || []).length,
      files: (conv.html.match(/class="file"/g) || []).length, words: conv.html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
      exists: existing.has(p.post_id),
    });
  }
  const subs = emails.filter(e => e.email?.includes('@'));
  return { token, posts: out, subscribers: subs.length, unsubscribed: subs.filter(e => e.email_disabled === 'true').length };
}

async function fetchMedia(url: string, cache: Map<string, string>, log: string[]) {
  if (cache.has(url)) return cache.get(url)!;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(45_000), headers: { 'User-Agent': 'TheTrogonImporter/1.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    let local: string;
    if (/\.pdf($|\?)/i.test(url) || buf.subarray(0, 5).toString() === '%PDF-') local = (await saveFile(buf, path.basename(new URL(url).pathname) || 'file.pdf', 'application/pdf')).url;
    else local = (await saveImage(buf)).url;
    cache.set(url, local);
    return local;
  } catch (e: any) {
    log.push(`Couldn’t download ${url.slice(0, 90)}… (${e.message}). Kept the Substack link.`);
    cache.set(url, url);
    return url;
  }
}

async function loadUpload(token: string) {
  if (!/^[a-f0-9]{24}$/.test(token)) throw new Error('Bad import token');
  const row = await one<{ data: Buffer }>(`SELECT data FROM import_uploads WHERE token=$1`, [token]);
  if (!row) throw new Error('This upload expired. Upload the zip again.');
  return readZip(row.data);
}

/** Imports (or re-imports) one post. Called once per post so each request stays short. */
export async function importOnePost(opts: { token: string; id: string; section: string; media: boolean }) {
  const { posts, html } = await loadUpload(opts.token);
  const p = posts.find(x => x.post_id === opts.id);
  if (!p) throw new Error('Post not found in the export');
  const log: string[] = []; const cache = new Map<string, string>();
  const title = p.title.trim();
  const conv = convertSubstackHtml(await html(p.post_id), title);
  let body = conv.html;
  if (opts.media) for (const u of conv.media) { const local = await fetchMedia(decode(u), cache, log); body = body.split(u.replace(/&/g, '&amp;')).join(local).split(u).join(local); }
  body = body.replace(/<div class="file" data-url="([^"]+)" data-name="([^"]*)" data-size=""><\/div>/g, '<div class="file" data-url="$1" data-name="$2" data-size="PDF"></div>');
  const section = opts.section || guessSection(title);
  const existing = await one<{ id: number }>(`SELECT id FROM posts WHERE source='substack' AND source_id=$1`, [p.post_id]);
  const date = new Date(p.post_date);
  if (existing) {
    await q(`UPDATE posts SET title=$2, subtitle=$3, section=$4, content_html=$5, content_json=NULL, updated_at=now() WHERE id=$1`, [existing.id, title, p.subtitle || '', section, body]);
  } else {
    let slug = slugify(title), n = 2; const base = slug;
    while (await one(`SELECT 1 FROM posts WHERE slug=$1`, [slug])) slug = `${base}-${n++}`;
    await q(`INSERT INTO posts (slug, title, subtitle, section, content_html, status, published_at, created_at, updated_at, send_email, send_push, email_sent_at, push_sent_at, source, source_id)
      VALUES ($1,$2,$3,$4,$5,'published',$6,$6,$6,false,false,$6,$6,'substack',$7)`, [slug, title, p.subtitle || '', section, body, date, p.post_id]);
  }
  invalidateFree();
  return { updated: !!existing, media: [...cache.values()].filter(isOwnMedia).length, warnings: log };
}

export async function importSubscribers(token: string) {
  const { emails } = await loadUpload(token);
  let added = 0;
  for (let i = 0; i < emails.length; i += 500) {
    const chunk = emails.slice(i, i + 500).map(e => ({ email: (e.email || '').trim().toLowerCase(), pref: e.email_disabled === 'true' ? 'none' : 'all', created: e.created_at || null, tok: crypto.randomBytes(18).toString('base64url') })).filter(e => e.email.includes('@'));
    if (!chunk.length) continue;
    const r = await q(`INSERT INTO users (email, unsubscribe_token, source, email_pref, created_at)
      SELECT x.email, x.tok, 'substack', x.pref, COALESCE(x.created::timestamptz, now())
      FROM jsonb_to_recordset($1::jsonb) AS x(email text, pref text, created text, tok text)
      ON CONFLICT (email) DO NOTHING RETURNING id`, [JSON.stringify(chunk)]);
    added += r.length;
  }
  return { added };
}
export const finishImport = (token: string) => q(`DELETE FROM import_uploads WHERE token=$1`, [token]);
