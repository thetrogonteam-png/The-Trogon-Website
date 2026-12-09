import Link from 'next/link';
import { LocalTime } from '@/components/LocalTime';
import { isOwnMedia } from '@/lib/storage';
import type { PostTeaser } from '@/lib/posts';
import { sectionName } from '@/lib/config';
import { paragraphExcerpt } from '@/lib/util';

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
      {kicker && <p className="kicker"><Link href={`/s/${p.section}`}>{sectionName(p.section)}</Link>{locked && <span className="lock" title="Free with an account"><svg width="9" height="10" viewBox="0 0 10 12" aria-hidden="true"><path d="M2.5 5V3.5a2.5 2.5 0 0 1 5 0V5" stroke="currentColor" strokeWidth="1.5" fill="none" /><rect x="1" y="5" width="8" height="6.5" rx="1.3" fill="currentColor" /></svg>Free with an account</span>}</p>}
      <h3 className={`hed hed-${size}`}><Link href={href}>{p.title}</Link></h3>
      {dek && summary && <p className={`dek ${size === 'xl' ? 'dek-l' : ''}`}>{summary}</p>}
      {date && <div className="meta"><LocalTime iso={p.published_at} f={date === 'ago' ? 'ago' : 'date'} /></div>}
    </article>
  );
}
