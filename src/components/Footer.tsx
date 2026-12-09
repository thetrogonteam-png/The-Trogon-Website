import Link from 'next/link';
import { GAMES } from '@/lib/games';
import { SECTIONS } from '@/lib/config';
import { q } from '@/lib/db';
import { getSettings } from '@/lib/settings';

export async function Footer() {
  const [pages, s] = await Promise.all([
    q<{ slug: string; title: string }>(`SELECT slug, title FROM pages WHERE in_footer ORDER BY sort, title`).catch(() => []),
    getSettings(),
  ]);
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div className="foot-grid">
          <div>
            <span className="logo"><img className="light" src="/brand/logo.png" alt="The Trogon" /><img className="dark" src="/brand/logo-dark.png" alt="" aria-hidden="true" /></span>
            <p style={{ margin: 0, maxWidth: 320 }}>Your trusted newsletter for reliable, independent analysis of Middle East geopolitics!</p>
          </div>
          <div><h3>Sections</h3><ul>{SECTIONS.map(x => <li key={x.slug}><Link href={`/s/${x.slug}`}>{x.name}</Link></li>)}<li><Link href="/archive">Archive</Link></li></ul></div>
          <div><h3>Games</h3><ul>{GAMES.map(gm => <li key={gm.href}><Link href={gm.href}>{gm.name}</Link></li>)}</ul>
            <h3 style={{ marginTop: 18 }}>The Trogon</h3><ul>{pages.map(p => <li key={p.slug}><Link href={`/p/${p.slug}`}>{p.title}</Link></li>)}</ul></div>
          <div><h3>Follow</h3><ul>
            <li><Link href="/signup">Sign up</Link></li>
            <li><Link href="/briefs">Middle East Briefs</Link></li>
            {s.whatsappUrl && <li><a href={s.whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp channel</a></li>}
          </ul></div>
        </div>
        <div className="foot-bottom"><span>© {new Date().getFullYear()} The Trogon. All rights reserved.</span><a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></div>
      </div>
    </footer>
  );
}
