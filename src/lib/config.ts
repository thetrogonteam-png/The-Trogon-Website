function siteUrl() {
  const env = (process.env.SITE_URL || '').trim().replace(/\/$/, '');
  if (process.env.VERCEL_ENV === 'production') return env && !/\.vercel\.app$/i.test(env) ? env : 'https://thetrogon.com';
  return env || (process.env.NODE_ENV === 'production' && process.env.VERCEL ? 'https://thetrogon.com' : 'http://localhost:3000');
}
export const SITE = {
  name: 'The Trogon',
  /** The site's public address, used in links, emails, sharing and the sitemap. The live site is always
   *  https://thetrogon.com (a SITE_URL left pointing at a .vercel.app test address is ignored there). */
  url: siteUrl(),
  description: 'Independent analysis of Israel, the Middle East and the powers that shape it.',
  teal: '#0e6462',
  freeLatestCount: 3,
};

export type Section = { slug: string; name: string; short?: string; blurb: string; alwaysFree?: boolean };
export const SECTIONS: Section[] = [
  { slug: 'israel', name: 'Israel', blurb: 'Israeli politics, security, and the conflicts in Gaza and the West Bank.' },
  { slug: 'iraq-lebanon-syria', name: 'Iraq, Lebanon & Syria', short: 'Levant & Iraq', blurb: 'The Levant and Iraq: Hezbollah, sectarian politics and the struggle over Syria.' },
  { slug: 'gulf-egypt', name: 'Gulf States & Egypt', short: 'Gulf & Egypt', blurb: 'Saudi Arabia, the Emirates, Qatar and the wider Gulf, plus Egypt.' },
  { slug: 'global-powers', name: 'Global Powers', blurb: 'Washington, Moscow, Beijing and Europe in the Middle East.' },
  { slug: 'iran-turkey', name: 'Iran & Turkey', short: 'Iran & Turkey', blurb: 'Tehran and Ankara, and the rivalries they drive across the region.' },
  { slug: 'announcements', name: 'Announcements', blurb: 'News about The Trogon.', alwaysFree: true },
];
export const sectionBySlug = (s: string) => SECTIONS.find(x => x.slug === s);
export const sectionName = (s: string) => sectionBySlug(s)?.name ?? s;
