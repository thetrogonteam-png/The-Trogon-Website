import type { Metadata } from 'next';
import { LocalTime } from '@/components/LocalTime';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { Story } from '@/components/Story';
import { Comments } from '@/components/Comments';
import { standingHtml } from '@/lib/standing';
import { getSettings } from '@/lib/settings';
import { SaveButton, ShareBar, TextSize, Tracker, SignupForm, DownloadPdf } from '@/components/client';
import { bySlug, access, related, lockedSet } from '@/lib/posts';
import { currentUser } from '@/lib/auth';
import { renderArticle, previewBlocks } from '@/lib/render';
import { q, one } from '@/lib/db';
import { SITE, sectionName } from '@/lib/config';
import { excerpt, readingMinutes } from '@/lib/util';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ welcome?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const post = await bySlug((await params).slug);
  if (!post || post.status !== 'published') return { title: 'Article not found' };
  const description = post.seo_description || post.subtitle || excerpt(post.content_html, 180);
  const image = post.social_image || post.cover_image || post.thumb || '/brand/og-default.jpg';
  return {
    title: post.seo_title || post.title, description,
    alternates: { canonical: `${SITE.url}/a/${post.slug}` },
    openGraph: { type: 'article', title: post.seo_title || post.title, description, url: `${SITE.url}/a/${post.slug}`, images: [{ url: image }], publishedTime: post.published_at, modifiedTime: post.display_date ? post.published_at : post.updated_at, section: sectionName(post.section) },
    twitter: { card: 'summary_large_image', title: post.seo_title || post.title, description, images: [image] },
  };
}

export default async function ArticlePage({ params, searchParams }: P) {
  const { slug } = await params;
  const sp = await searchParams;
  const [post, user, settings] = await Promise.all([bySlug(slug), currentUser(), getSettings()]);
  const isAdmin = user?.role === 'admin';
  if (!post || (post.status !== 'published' && !isAdmin)) notFound();

  const acc = await access(post, user, settings.paidPlansEnabled);
  const { html, hasTweet } = renderArticle(acc.open ? post.content_html : previewBlocks(post.content_html, 3));
  const [saved, rel] = await Promise.all([
    user ? one(`SELECT 1 FROM saves WHERE user_id=$1 AND post_id=$2`, [user.id, post.id]) : null,
    related(post, 4),
  ]);
  const relLocked = await lockedSet(rel, user);
  if (user && acc.open && post.status === 'published') q(`INSERT INTO reading_history (user_id, post_id) VALUES ($1,$2) ON CONFLICT (user_id, post_id) DO UPDATE SET read_at=now()`, [user.id, post.id]).catch(() => {});
  const url = `${SITE.url}/a/${post.slug}`;
  const date = post.published_at || post.scheduled_at || post.updated_at;
  const updated = post.published_at && new Date(post.updated_at).getTime() - new Date(post.published_at).getTime() > 6 * 3600_000 && post.source === 'editor' && !post.display_date; // a custom date is the only date readers see

  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'NewsArticle', headline: post.title, description: post.subtitle || undefined,
    datePublished: post.published_at, dateModified: post.display_date ? post.published_at : post.updated_at, articleSection: sectionName(post.section),
    image: [post.cover_image || post.thumb ? new URL(post.cover_image || post.thumb!, SITE.url).toString() : `${SITE.url}/brand/og-default.jpg`],
    author: { '@type': 'Organization', name: SITE.name, url: SITE.url },
    publisher: { '@type': 'Organization', name: SITE.name, logo: { '@type': 'ImageObject', url: `${SITE.url}/brand/logo.png` } },
    mainEntityOfPage: url,
    isAccessibleForFree: acc.reason === 'free-latest' || acc.reason === 'always-free',
    ...(acc.reason === 'free-latest' || acc.reason === 'always-free' ? {} : { hasPart: { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywalled' } }),
  };

  const notes = await getSettings(); const intro = standingHtml(notes.articleIntro), outro = standingHtml(notes.articleOutro);
  const printDate = new Date(date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }).replace(/"/g, '');
  return (<>
    <Header active={post.section} />
    <main id="main" className="wrap">
      {post.status !== 'published' && <div className="notice" style={{ maxWidth: 720, margin: '20px auto 0' }}>Preview. This article is a {post.status === 'scheduled' ? `scheduled post` : 'draft'} and isn’t visible to readers. <Link href={`/admin/posts/${post.id}`}>Back to editor</Link></div>}
      {sp.welcome && <div className="notice" style={{ maxWidth: 720, margin: '20px auto 0' }}>Welcome to The Trogon. You now have full access to the archive, and new articles will come to your inbox.</div>}
      {/* Print pages repeat the date and teal rules, like The Trogon's newsletter layout. */}
      <style>{`@media print { @page { @top-left { content: "${printDate}"; } @top-right { content: "${post.issue_number ? `Issue #${post.issue_number}` : ''}"; } } @page :first { @top-left { content: none; border: 0; } @top-right { content: none; border: 0; } } }`}</style>
      <article className="article tr">
        <div className="print-mast" aria-hidden="true"><img src="/brand/logo.png" alt="" /></div>
        {intro.length > 0 && <div className="tr-note tr-intro">{intro.map((l, i) => <p key={i} dangerouslySetInnerHTML={{ __html: l }} />)}</div>}
        <div className="tr-date">
          <strong><LocalTime iso={date} /></strong>
          {post.issue_number && <strong className="tr-issue">Issue #{post.issue_number}</strong>}
          <span className="tr-meta">
            {updated && <>Updated <LocalTime iso={post.updated_at} /> · </>}{readingMinutes(post.content_html)} min read
            <span className="tools"><TextSize /><SaveButton postId={post.id} initial={!!saved} signedIn={!!user} next={`/a/${post.slug}`} /></span>
          </span>
        </div>
        <header className="article-head">
          <p className="kicker"><Link href={`/s/${post.section}`}>{sectionName(post.section)}</Link></p>
          <h1 className="hed">{post.title}</h1>
          {post.subtitle && <p className="dek">{post.subtitle}</p>}
        </header>
        <hr className="tr-rule head" />
        {/* Older posts whose only picture was the old lead-picture field still show it, as their first picture. */}
        {post.cover_image && !/<img\s/.test(post.content_html) && <div className="prose"><figure className="fig fig-normal"><img src={post.cover_image} alt="" />{post.cover_caption && <figcaption>{post.cover_caption}</figcaption>}</figure></div>}
        <div className={`prose ${acc.open ? '' : 'paywalled'}`} dangerouslySetInnerHTML={{ __html: html }} />
        {acc.open && outro.length > 0 && <div className="tr-note tr-outro">{outro.map((l, i) => <p key={i} dangerouslySetInnerHTML={{ __html: l }} />)}</div>}
        {!acc.open && (
          <div className="wall">
            <div className="wall-box">
              <img src="/brand/mark.png" alt="" />
              {acc.reason === 'needs-paid' ? (<>
                <h2>This article is for paid subscribers</h2>
                <p>Upgrade to read it in full and support independent analysis.</p>
                <Link className="btn" href="/subscribe">See plans</Link>
              </>) : (<>
                <h2>Sign up to keep reading</h2>
                <p>Our three newest articles are open to everyone. Sign up free to read the full archive, including this piece, and get new articles by email.</p>
                <SignupForm next={`/a/${post.slug}`} compact />
                <p className="fine">Already have an account? <Link href={`/login?next=/a/${post.slug}`}>Sign in</Link>. Free, no card needed.</p>
              </>)}
            </div>
          </div>
        )}
        <div id="article-end" />
        {acc.open && <><hr className="tr-rule end" /><DownloadPdf /><div className="article-foot"><ShareBar url={url} title={post.title} /></div></>}
      </article>

      {post.status === 'published' && <Comments postId={post.id} user={user} next={`/a/${post.slug}`} />}

      {rel.length > 0 && (
        <section className="band" aria-labelledby="rel-h" style={{ borderTop: '1px solid var(--rule-strong)', borderBottom: 0 }}>
          <h2 className="band-title" id="rel-h">More from The Trogon</h2>
          <div className="grid-4">{rel.map(p => <Story key={p.id} p={p} size="s" image="photo" locked={relLocked.has(p.id)} />)}</div>
        </section>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      {hasTweet && <script async src="https://platform.twitter.com/widgets.js" />}
      {post.status === 'published' && <Tracker postId={post.id} path={`/a/${post.slug}`} />}
    </main>
  </>);
}
