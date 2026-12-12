import Link from 'next/link';
import { GAMES } from '@/lib/games';
import { BriefsRail } from '@/components/BriefsRail';
import { SignupForm } from '@/components/client';
import { LocalTime } from '@/components/LocalTime';
import { isOwnMedia } from '@/lib/storage';
import { sectionName } from '@/lib/config';
import { paragraphExcerpt } from '@/lib/util';
import { ROW_PRESETS, phoneBlocks, type Article, type Block, type HomeLayout, type StoryStyle } from '@/lib/homeLayout';
import { Mark } from '@/components/Mark';

type Ctx = { resolved: Map<string, Article[]>; locked: Set<number>; signedIn: boolean; mostRead: Article[] };

const small = (src: string) => (isOwnMedia(src) && src.endsWith('.webp') && !src.endsWith('-800.webp') ? src.replace(/\.webp$/, '-800.webp') : src);
const summary = (a: Article, n = 220) => a.subtitle || paragraphExcerpt(a.head || '', n);

function Kicker({ a, ctx, show = true }: { a: Article; ctx: Ctx; show?: boolean }) {
  if (!show && !ctx.locked.has(a.id)) return null;
  return <p className="kicker">{show && <Link href={`/s/${a.section}`}>{sectionName(a.section)}</Link>}{ctx.locked.has(a.id) && <span className="lock" title="Free with an account"><svg width="9" height="10" viewBox="0 0 10 12" aria-hidden="true"><path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5" stroke="currentColor" strokeWidth="1.5" fill="none" /><rect x="1" y="5" width="8" height="6.5" rx="1.3" fill="currentColor" /></svg>Free with an account</span>}</p>;
}
function Img({ a, big, ratio = 'photo' }: { a: Article; big?: boolean; ratio?: 'photo' | 'wide' | 'square' }) {
  if (!a.thumb) return null;
  return <Link href={`/a/${a.slug}`} className={`thumb hp-img hp-${ratio}`} tabIndex={-1} aria-hidden="true"><img src={big ? a.thumb : small(a.thumb)} alt="" loading={big ? 'eager' : 'lazy'} /></Link>;
}
const Meta = ({ a }: { a: Article }) => <div className="meta"><LocalTime iso={a.published_at} f="ago" /></div>;

function Story({ a, style, ctx, kicker = true }: { a: Article; style: StoryStyle; ctx: Ctx; kicker?: boolean }) {
  const h = <h3 className={`hed ${style === 'lead' ? 'hed-xl' : style === 'headline' ? 'hed-s' : style === 'image-left' ? 'hed-m' : 'hed-m'}`}><Link href={`/a/${a.slug}`}>{a.title}</Link></h3>;
  if (style === 'image-left') return (
    <article className="hp-story hp-left">{a.thumb && <Img a={a} ratio="square" />}<div><Kicker a={a} ctx={ctx} show={kicker} />{h}<Meta a={a} /></div></article>
  );
  return (
    <article className={`hp-story hp-${style}`}>
      {(style === 'lead' || style === 'image-top') && <Img a={a} big={style === 'lead'} ratio={style === 'lead' ? 'wide' : 'photo'} />}
      <Kicker a={a} ctx={ctx} show={kicker} />
      {h}
      {style !== 'headline' && summary(a) && <p className={`dek ${style === 'lead' ? 'dek-l' : ''}`}>{summary(a, style === 'lead' ? 260 : 150)}</p>}
      <Meta a={a} />
    </article>
  );
}

function BlockView({ b, ctx }: { b: Block; ctx: Ctx }) {
  const items = ctx.resolved.get(b.id) ?? [];
  switch (b.type) {
    case 'package': {
      if (!items.length) return null;
      const [first, ...rest] = items;
      const inner = (
        <div className={`hp-package ${first.thumb ? '' : 'no-img'} ${b.imageSide === 'left' ? 'img-left' : ''}`}>
          <div className="hp-package-text">
            <article className="hp-story">
              <Kicker a={first} ctx={ctx} />
              <h3 className="hed hed-l"><Link href={`/a/${first.slug}`}>{first.title}</Link></h3>
              {summary(first) && <p className="dek">{summary(first, 240)}</p>}
              <Meta a={first} />
            </article>
            {rest.map(a => <article key={a.id} className="hp-story hp-more"><Kicker a={a} ctx={ctx} show={a.section !== first.section} /><h3 className="hed hed-m"><Link href={`/a/${a.slug}`}>{a.title}</Link></h3><Meta a={a} /></article>)}
          </div>
          {first.thumb && <figure className="hp-package-img"><Img a={first} big ratio="wide" />{first.cover_caption && <figcaption className="caption">{first.cover_caption}</figcaption>}</figure>}
        </div>
      );
      if (!b.boxed) return inner;
      return (
        <section className="hp-box">
          {b.boxTitle && <h2 className="hp-box-title"><span>{b.boxTitle}</span></h2>}
          {inner}
          {b.boxFooter && !ctx.signedIn && <p className="hp-box-foot">For more stories you can read free, <Link href="/signup">sign up</Link>.</p>}
        </section>
      );
    }
    case 'story': return items[0] ? <Story a={items[0]} style={b.style} ctx={ctx} /> : null;
    case 'grid': return items.length ? <div className={`hp-grid cols-${b.columns}`}>{items.map(a => <Story key={a.id} a={a} style={b.style} ctx={ctx} />)}</div> : null;
    case 'latest': return items.length ? (b.style === 'grid'
      ? <div className={`hp-grid cols-${Math.min(4, Math.max(2, items.length))}`}>{items.map(a => <Story key={a.id} a={a} style="image-top" ctx={ctx} />)}</div>
      : <div className="hp-list">{items.map(a => <article key={a.id} className="hp-list-item"><Kicker a={a} ctx={ctx} /><h3 className="hed hed-s"><Link href={`/a/${a.slug}`}>{a.title}</Link></h3></article>)}</div>) : null;
    case 'list': return items.length ? (
      <section className="hp-list">
        {b.title && <h2 className="hp-list-title">{b.link ? <Link href={b.link}>{b.title}</Link> : b.title}</h2>}
        {b.numbered ? <ol>{items.map(a => <li key={a.id}><Link className="hed hed-s" href={`/a/${a.slug}`}>{a.title}</Link></li>)}</ol>
          : items.map(a => <article key={a.id} className="hp-list-item"><Kicker a={a} ctx={ctx} show={false} /><h3 className="hed hed-s"><Link href={`/a/${a.slug}`}>{a.title}</Link></h3><Meta a={a} /></article>)}
      </section>) : null;
    case 'mostRead': {
      const list = ctx.mostRead.slice(0, b.count);
      if (!list.length) return null;
      return <section className="hp-list popular"><h2 className="hp-list-title">{b.title || 'Most read'}</h2><ol>{list.map(a => <li key={a.id}><Link className="hed hed-s" href={`/a/${a.slug}`}>{a.title}</Link></li>)}</ol></section>;
    }
    case 'divider': return (
      <div className="hp-divider">
        <h2>{b.link ? <Link href={b.link}>{b.title}</Link> : b.title}</h2>
        {b.links.map((l, i) => <Link key={i} href={l.url || '/'}>{l.label}</Link>)}
      </div>
    );
    case 'button': return <p className="hp-button" style={{ textAlign: b.align }}><Link className={b.variant === 'outline' ? 'btn ghost' : 'btn'} href={b.url || '/'}>{b.label}</Link></p>;
    case 'text': return <section className="hp-text">{b.title && <h2 className="hp-list-title">{b.title}</h2>}{b.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</section>;
    case 'briefs': return <BriefsRail />;
    case 'signup': return ctx.signedIn ? null : (
      <section className="cta-band" aria-label="Sign up">
        <Mark />
        <div><h2>Read the full archive, free</h2><p>Sign up to read every article and get new analysis in your inbox.</p></div>
        <SignupForm next="/" compact />
      </section>
    );
    case 'games': return (
      <div className="hp-games-list">
        {GAMES.map(gm => (
          <Link key={gm.href} href={gm.href} className="hp-games">
            <img src={gm.img} alt="" />
            <span><small>Games</small><strong>{gm.name}</strong>{gm.pitch}</span>
          </Link>))}
      </div>
    );
  }
}

export function HomeView({ layout, ...ctx }: Ctx & { layout: HomeLayout }) {
  return (<>
    <div className="home-desktop">
      {layout.rows.map(r => (
        <section key={r.id} className={`hp-row preset-${r.preset}`} style={{ gridTemplateColumns: ROW_PRESETS[r.preset].cols.map(c => `minmax(0, ${c}fr)`).join(' ') }}>
          {r.columns.map((col, i) => <div key={i} className="hp-col">{col.map(b => <div key={b.id} className={`hp-block hp-b-${b.type}`}><BlockView b={b} ctx={ctx} /></div>)}</div>)}
        </section>
      ))}
    </div>
    <div className="home-phone">
      {phoneBlocks(layout).map(b => <div key={b.id} className={`hp-block hp-b-${b.type}`}><BlockView b={b} ctx={ctx} /></div>)}
    </div>
  </>);
}
