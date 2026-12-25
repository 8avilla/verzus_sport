import type { Metadata } from 'next';
import { getActiveProducts, getCategories } from '@/lib/store-data';
import { BRAND } from '@/lib/brand';
import Hero from '@/components/Hero';
import TrustBand from '@/components/TrustBand';
import TeamGrid from '@/components/TeamGrid';
import ProductGrid from '@/components/ProductGrid';
import QualityHighlights from '@/components/QualityHighlights';
import FAQ from '@/components/FAQ';
import SizeGuide from '@/components/SizeGuide';
import PageviewTracker from '@/components/PageviewTracker';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = {
  title: `${BRAND.name} | Camisetas de Fútbol`,
  description: `Camisetas de fútbol con diseño propio en ${BRAND.name}. Stock disponible por talla y envíos a toda Colombia.`,
  alternates: { canonical: '/' },
  openGraph: {
    title: `${BRAND.name} | Camisetas de Fútbol`,
    description: 'Camisetas de fútbol con diseño propio. Stock real en Colombia y envío a todo el país.',
    url: '/',
  },
};

export default async function Home() {
  const [products, categories] = await Promise.all([
    getActiveProducts().catch(() => []),
    getCategories().catch(() => []),
  ]);

  return (
    <main className="flex-1 w-full">
      <PageviewTracker />
      <Hero productCount={products.length} />
      <TrustBand />

      <TeamGrid products={products} />

      <section id="catalogo" className="max-w-7xl mx-auto w-full px-5 sm:px-6 py-12 sm:py-16">
        <ProductGrid products={products} categories={categories} />
      </section>

      <Reveal>
        <QualityHighlights />
      </Reveal>

      <Reveal>
        <SizeGuide />
      </Reveal>

      <Reveal>
        <FAQ />
      </Reveal>
    </main>
  );
}
