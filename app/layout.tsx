import type { Metadata } from "next";
import { Geist, Barlow_Condensed } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/components/CartProvider";
import { PopupProvider } from "@/components/PopupProvider";
import StoreShell from "@/components/StoreShell";
import WebVitals from "@/components/WebVitals";
import { getAnnouncement } from "@/lib/store-data";
import { BRAND } from "@/lib/brand";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
  style: ["normal", "italic"],
});

const SITE_URL = BRAND.siteUrl;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${BRAND.name} | Camisetas de Fútbol`,
    template: `%s | ${BRAND.name}`,
  },
  description:
    `${BRAND.name}: camisetas de fútbol con diseño propio. Stock disponible en Colombia y envíos a todo el país.`,
  keywords: [
    'verzus', 'verzus sport', 'camisetas de futbol', 'camisetas diseños originales colombia',
    'camisetas futbol colombiano', 'ropa deportiva lujo', 'tienda futbol Colombia',
  ],
  authors: [{ name: BRAND.name }],
  creator: BRAND.name,
  openGraph: {
    type: 'website',
    locale: 'es_CO',
    url: SITE_URL,
    siteName: BRAND.name,
    title: `${BRAND.name} — Camisetas de Fútbol · Diseños Originales`,
    description: 'Diseños originales de autor inspirados en el fútbol. Stock inmediato y envío asegurado a toda Colombia.',
    images: [{ url: BRAND.hero, width: 1200, height: 1200, alt: BRAND.name }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${BRAND.name} — Camisetas de Fútbol · Diseños Originales`,
    description: 'Diseños originales de autor inspirados en el fútbol. Stock inmediato y envío asegurado a toda Colombia.',
    images: [BRAND.hero],
  },
  robots: { index: true, follow: true },
  alternates: { canonical: SITE_URL },
};

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: BRAND.name,
  url: SITE_URL,
  logo: `${SITE_URL}${BRAND.logo}`,
  description: `${BRAND.name} — ${BRAND.tagline}.`,
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: '+57-300-249-3031',
    contactType: 'customer service',
    availableLanguage: 'Spanish',
  },
};

const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: BRAND.name,
  url: SITE_URL,
};

async function getAnnouncementSettings(): Promise<{ text: string; enabled: boolean } | undefined> {
  try {
    return (await getAnnouncement()) ?? undefined;
  } catch { /* fallback to defaults */ }
  return undefined;
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const announcement = await getAnnouncementSettings();

  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${barlowCondensed.variable} h-full`}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#f2f4f7]">
        <WebVitals />
        <CartProvider>
          <PopupProvider>
            <StoreShell announcement={announcement}>
              {children}
            </StoreShell>
          </PopupProvider>
        </CartProvider>
      </body>
    </html>
  );
}
