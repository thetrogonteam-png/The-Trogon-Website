import Link from 'next/link';
import { SECTIONS } from '@/lib/config';
import { currentUser } from '@/lib/auth';
import { AccountTag } from './AccountTag';
import { ThemeToggle } from './client';
import { EditionDate } from './LocalTime';
import { HeaderSearch } from './HeaderSearch';
import { GamesMenu } from './GamesMenu';


export async function Header({ active }: { active?: string }) {
  const user = await currentUser();
  return (
    <header>
      <a className="skip" href="#main">Skip to content</a>
      <div className="util">
        <div className="wrap">
          <nav aria-label="Utility">
            <Link href="/briefs"><span className="u-long">Middle East </span>Briefs{!user && <AccountTag short />}</Link>
            <Link className="u-wide" href="/archive">Archive</Link>
            <Link className="u-wide" href="/p/about">About</Link>
          </nav>
          <nav aria-label="Account">
            <HeaderSearch />
            <ThemeToggle />
            {user ? (
              <>
                {user.role === 'admin' && <Link href="/admin"><strong>Dashboard</strong></Link>}
                <Link className="u-me" href="/account">{user.name || 'My account'}</Link>
              </>
            ) : null}
          </nav>
        </div>
      </div>
      <div className="wrap">
        <div className="masthead">
          <div className="left"><EditionDate /></div>
          <Link href="/" className="logo" aria-label="The Trogon, home">
            <img className="light" src="/brand/logo.png" alt="The Trogon" width={1400} height={490} />
            <img className="dark" src="/brand/logo-dark.png" alt="" aria-hidden="true" width={1400} height={490} />
          </Link>
          <div className="right">
            {!user && <><Link className="btn ghost small" href="/login">Sign in</Link><Link className="btn" href="/signup">Sign up</Link></>}
            {user && user.role !== 'admin' && <Link className="btn ghost small" href="/for-you">For you</Link>}
          </div>
        </div>
        <nav className="sections" aria-label="Sections">
          <ul>
            {SECTIONS.map(s => (
              <li key={s.slug}><Link href={`/s/${s.slug}`} aria-current={active === s.slug ? 'page' : undefined}>{s.name}</Link></li>
            ))}
            <li><Link href="/archive" aria-current={active === 'archive' ? 'page' : undefined}>Archive</Link></li>
            <GamesMenu active={active === 'games'} />
          </ul>
        </nav>
      </div>
    </header>
  );
}
// (search lives in HeaderSearch)
export const SearchIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
