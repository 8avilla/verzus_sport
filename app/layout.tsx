import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { DM_Serif_Display } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/components/CartProvider";
import { PopupProvider } from "@/components/PopupProvider";
import StoreShell from "@/components/StoreShell";
import WebVitals from "@/components/WebVitals";
import { getAnnouncement } from "@/lib/store-data";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const dmSerifDisplay = DM_Serif_Display({
  variable: "--font-dm-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://marocreaciones.com';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Maro Creaciones',
    template: '%s | Maro Creaciones',
  },
  description:
    'Tienda oficial de Maro Creaciones. Diseños exclusivos. Envíos a toda Colombia.',
  keywords: [
    'maro creaciones', 'tienda maro creaciones', 'creaciones artesanales',
    'diseños exclusivos', 'tienda en línea Colombia',
  ],
  authors: [{ name: 'Maro Creaciones' }],
  creator: 'Maro Creaciones',
  openGraph: {
    type: 'website',
    locale: 'es_CO',
    url: SITE_URL,
    siteName: 'Maro Creaciones',
    title: 'Maro Creaciones',
    description: 'Tienda oficial de Maro Creaciones. Diseños exclusivos. Envíos a toda Colombia.',
    images: [{ url: '/images/hero_colombia.jpg', width: 1200, height: 630, alt: 'Maro Creaciones' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Maro Creaciones',
    description: 'Tienda oficial de Maro Creaciones. Envíos a toda Colombia.',
    images: ['/images/hero_colombia.jpg'],
  },
  robots: { index: true, follow: true },
  alternates: { canonical: SITE_URL },
};

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Maro Creaciones',
  url: SITE_URL,
  logo: `${SITE_URL}/images/hero_colombia.jpg`,
  description: 'Tienda oficial de Maro Creaciones.',
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: '+57-312-897-7257',
    contactType: 'customer service',
    availableLanguage: 'Spanish',
  },
};

const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Maro Creaciones',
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
      className={`${geistSans.variable} ${dmSerifDisplay.variable} h-full`}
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
      <body className="min-h-full flex flex-col bg-[#fbf8f3]">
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
