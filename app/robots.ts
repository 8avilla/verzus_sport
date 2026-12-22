import type { MetadataRoute } from 'next';

import { BRAND } from '@/lib/brand';

const SITE_URL = BRAND.siteUrl;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api/', '/carrito', '/checkout', '/seguimiento'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
