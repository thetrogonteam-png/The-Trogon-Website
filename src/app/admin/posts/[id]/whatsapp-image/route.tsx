import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { one } from '@/lib/db';
import { adminOrNull } from '@/lib/auth';
import { sectionName } from '@/lib/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const asset = (f: string) => readFile(path.join(process.cwd(), 'assets/og', f));
const TEAL = '#0e6462';

/** The article's opening: the first sentence or two of the first real paragraph, about 40 words at most. */
function hook(html: string) {
  const decode = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;| /g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&rsquo;/g, '’').replace(/&lsquo;/g, '‘').replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
  // top-level paragraphs only (not inside quotes, boxes or lists)
  const body = html.replace(/<(blockquote|aside|ul|ol|figure|div)[\s\S]*?<\/\1>/gi, '');
  const first = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map(m => decode(m[1])).find(t => t.split(' ').length >= 6) ?? '';
  const sentences = first.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [first];
  let out = '';
  for (const s of sentences) {
    const next = (out + s).trim();
    if (out && next.split(' ').length > 40) break;
    out = next + ' ';
  }
  out = out.trim();
  const words = out.split(' ');
  if (words.length > 40) out = words.slice(0, 40).join(' ').replace(/[,;:—–-]+$/, '');
  return out ? out.replace(/[.!?]["”’)]*$/, m => m) + ' …' : '';
}

/** A ready-to-post 1080×1080 picture for WhatsApp that looks like the top of the article, fading out. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminOrNull())) return new Response('Not allowed', { status: 401 });
  const p = await one<{ slug: string; title: string; section: string; published_at: string | null; display_date: string | null; content_html: string; pic: string | null }>(
    `SELECT slug, title, section, published_at, display_date, content_html,
       COALESCE(social_image, substring(content_html from '<img[^>]*src="([^"]+)"'), cover_image) AS pic FROM posts WHERE id=$1`, [Number((await params).id)]);
  if (!p) return new Response('Not found', { status: 404 });

  // plan the space: the headline takes what it needs, the picture gets as much of the rest as possible
  const titleSize = p.title.length > 90 ? 44 : p.title.length > 55 ? 50 : 58;
  const perLine = Math.floor(940 / (titleSize * 0.58));
  const lines = Math.min(4, Math.ceil(p.title.length / perLine));
  const picH = Math.max(280, Math.min(480, Math.round(1080 - 200 - (36 + lines * titleSize * 1.2) - 24 - 22 - 96 - 150)));
  const origin = new URL(req.url).origin;
  let picture: string | null = null;
  if (p.pic) {
    try {
      const r = await fetch(new URL(p.pic, origin), { headers: { cookie: req.headers.get('cookie') ?? '' } });
      if (r.ok) {
        // fill the width, then keep a band a little above the middle (where faces and subjects usually are)
        const scaled = sharp(Buffer.from(await r.arrayBuffer())).rotate().resize({ width: 940 });
        const buf = await scaled.toBuffer({ resolveWithObject: true });
        const h = buf.info.height;
        const pic = h >= picH ? sharp(buf.data).extract({ left: 0, top: Math.round((h - picH) * 0.45), width: 940, height: picH }) : sharp(buf.data).resize(940, picH, { fit: 'cover' });
        picture = 'data:image/jpeg;base64,' + (await pic.jpeg({ quality: 88 }).toBuffer()).toString('base64');
      }
    } catch { /* no picture then */ }
  }
  const [logo, m7, m9, r4, r7] = await Promise.all([asset('logo.png'), asset('merriweather-latin-700-normal.woff'), asset('merriweather-latin-900-normal.woff'), asset('roboto-slab-latin-400-normal.woff'), asset('roboto-slab-latin-700-normal.woff')]);
  const date = new Date(p.display_date || p.published_at || Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Jerusalem' });
  const text = hook(p.content_html);

  const img = new ImageResponse(
    (
      <div style={{ width: 1080, height: 1080, display: 'flex', flexDirection: 'column', background: '#fdfbf6', position: 'relative', fontFamily: 'Roboto Slab' }}>
        <div style={{ display: 'flex', height: 10, background: TEAL }} />
        <div style={{ display: 'flex', flexDirection: 'column', padding: '30px 70px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 16, borderBottom: '1px solid #222' }}>
            <img src={`data:image/png;base64,${logo.toString('base64')}`} width={229} height={80} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 18, paddingBottom: 10, borderBottom: `2px solid ${TEAL}` }}>
            <div style={{ display: 'flex', fontFamily: 'Merriweather', fontWeight: 900, fontSize: 21, color: TEAL, letterSpacing: 2.5, textTransform: 'uppercase' }}>{sectionName(p.section)}</div>
            <div style={{ display: 'flex', fontSize: 21, fontWeight: 700, color: '#333' }}>{date}</div>
          </div>
          <div style={{ display: 'flex', marginTop: 18, fontFamily: 'Merriweather', fontWeight: 900, fontSize: titleSize, lineHeight: 1.2, color: '#111', paddingBottom: 18, borderBottom: `2px solid ${TEAL}` }}>{p.title.replace(/(\w)'/g, '$1’').replace(/'/g, '‘')}</div>
          {picture && <img src={picture} width={940} height={picH} style={{ marginTop: 24, objectFit: 'cover' }} />}
          {text && <div style={{ display: 'flex', marginTop: 22, padding: '0 6px', fontSize: 30, lineHeight: 1.55, color: '#1d1d1d' }}>{'\u00a0\u00a0\u00a0' + text}</div>}
        </div>
        {/* fade toward the bottom, then the call to read on */}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 210, display: 'flex', backgroundImage: 'linear-gradient(to bottom, rgba(253,251,246,0) 0%, rgba(253,251,246,0.85) 40%, #fdfbf6 62%)' }} />
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 42, display: 'flex', justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', background: TEAL, color: '#ffffff', borderRadius: 999, padding: '16px 38px', fontFamily: 'Merriweather', fontWeight: 900, fontSize: 27, boxShadow: '0 6px 18px rgba(14,100,98,.35)' }}>Read the full article at thetrogon.com</div>
        </div>
      </div>
    ),
    {
      width: 1080, height: 1080,
      fonts: [
        { name: 'Merriweather', data: m7, weight: 700, style: 'normal' }, { name: 'Merriweather', data: m9, weight: 900, style: 'normal' },
        { name: 'Roboto Slab', data: r4, weight: 400, style: 'normal' }, { name: 'Roboto Slab', data: r7, weight: 700, style: 'normal' },
      ],
    },
  );
  const png = Buffer.from(await img.arrayBuffer());
  const file = `The Trogon - ${p.slug}.png`;
  const download = new URL(req.url).searchParams.get('download') !== '0';
  return new Response(new Uint8Array(png), { headers: {
    'Content-Type': 'image/png', 'Cache-Control': 'private, no-store',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${file}"`,
  } });
}
