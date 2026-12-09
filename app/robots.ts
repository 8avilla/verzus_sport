import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://marocreaciones.com';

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
