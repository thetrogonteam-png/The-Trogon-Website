import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/config';
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/account', '/auth/', '/for-you', '/unsubscribe', '/reset'] }], sitemap: `${SITE.url}/sitemap.xml` };
}
