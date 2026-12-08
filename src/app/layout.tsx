import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/source-serif-4/opsz.css';
import '@fontsource-variable/source-serif-4/opsz-italic.css';
import '@fontsource/libre-franklin/400.css';
import '@fontsource/libre-franklin/500.css';
import '@fontsource/libre-franklin/600.css';
import '@fontsource/libre-franklin/700.css';
import './globals.css';
import { SITE } from '@/lib/config';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: Middle East analysis`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/favicon.ico' }, { url: '/brand/icon-192.png', type: 'image/png', sizes: '192x192' }], apple: '/brand/apple-touch-icon.png' },
  openGraph: { siteName: SITE.name, type: 'website', images: [{ url: '/brand/og-default.jpg', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image' },
  alternates: { types: { 'application/rss+xml': `${SITE.url}/rss.xml` } },
  appleWebApp: { capable: true, title: SITE.name, statusBarStyle: 'default' },
};
export const viewport: Viewport = { themeColor: '#0e6462', width: 'device-width', initialScale: 1 };

// Applies the saved theme & text size before paint (no flash).
const prefs = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark';var s=localStorage.getItem('textSize');if(s)document.documentElement.style.setProperty('--article-size',s+'px')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prefs }} />
        {process.env.PLAUSIBLE_DOMAIN && <script defer data-domain={process.env.PLAUSIBLE_DOMAIN} src="https://plausible.io/js/script.js" />}
      </head>
      <body>{children}</body>
    </html>
  );
}
