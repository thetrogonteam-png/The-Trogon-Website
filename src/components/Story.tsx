import Link from 'next/link';
import { isOwnMedia } from '@/lib/storage';
import type { PostTeaser } from '@/lib/posts';
import { sectionName } from '@/lib/config';
import { paragraphExcerpt, fmtDate, timeAgo } from '@/lib/util';

type Props = { p: PostTeaser; size?: 'xl' | 'l' | 'm' | 's'; image?: false | 'wide' | 'photo'; dek?: boolean; kicker?: boolean; locked?: boolean; date?: 'ago' | 'full' | false };
export function Story({ p, size = 'm', image = false, dek = true, kicker = true, locked, date = 'ago' }: Props) {
  const href = `/a/${p.slug}`;
  const summary = p.subtitle || paragraphExcerpt(p.head, size === 'xl' ? 260 : 160);
  return (
    <article className={size === 'xl' ? 'lead-story' : undefined}>
      {image && p.thumb && (
        <Link href={href} className={`thumb ${image === 'wide' ? 'ratio-wide' : 'ratio-photo'}`} tabIndex={-1} aria-hidden="true">
          <img src={size !== 'xl' && isOwnMedia(p.thumb) ? p.thumb.replace(/\.webp$/, '-800.webp') : p.thumb} alt="" loading={size === 'xl' ? 'eager' : 'lazy'} />
        </Link>
      )}
      {kicker && <p className="kicker"><Link href={`/s/${p.section}`}>{sectionName(p.section)}</Link>{locked && <span className="lock" title="Free account required">Subscribers</span>}</p>}
      <h3 className={`hed hed-${size}`}><Link href={href}>{p.title}</Link></h3>
      {dek && summary && <p className={`dek ${size === 'xl' ? 'dek-l' : ''}`}>{summary}</p>}
      {date && <div className="meta"><time dateTime={new Date(p.published_at).toISOString()}>{date === 'ago' ? timeAgo(p.published_at) : fmtDate(p.published_at)}</time></div>}
    </article>
  );
}
