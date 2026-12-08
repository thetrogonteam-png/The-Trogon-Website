'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export function AdminNav({ counts }: { counts: { drafts: number; subs: number; comments: number } }) {
  const p = usePathname();
  const items: [string, string, number?][] = [
    ['/admin', 'Dashboard'], ['/admin/home', 'Home page'], ['/admin/posts', 'Posts', counts.drafts || undefined], ['/admin/stats', 'Stats'],
    ['/admin/subscribers', 'Subscribers', counts.subs], ['/admin/comments', 'Comments', counts.comments || undefined],
    ['/admin/briefs', 'Briefs'], ['/admin/pages', 'Pages'], ['/admin/import', 'Import'], ['/admin/settings', 'Settings'],
  ];
  return (
    <nav aria-label="Dashboard">
      {items.map(([href, label, n]) => {
        const on = href === '/admin' ? p === href : p.startsWith(href);
        return <Link key={href} href={href} aria-current={on ? 'page' : undefined}>{label}{n !== undefined && <span className="n">{n.toLocaleString()}</span>}</Link>;
      })}
    </nav>
  );
}
