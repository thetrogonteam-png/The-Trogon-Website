'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
const items = [['/account', 'Account & email'], ['/account/saved', 'Saved articles'], ['/account/history', 'Reading history'], ['/for-you', 'For you']];
export function AccountNav() {
  const path = usePathname();
  return <nav aria-label="Account">{items.map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? 'page' : undefined}>{l}</Link>)}</nav>;
}
