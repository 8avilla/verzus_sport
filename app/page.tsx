import type { Metadata } from 'next';
import { getActiveProducts, getCategories } from '@/lib/store-data';
import Hero from '@/components/Hero';
import TrustBand from '@/components/TrustBand';
import ProductGrid from '@/components/ProductGrid';
import FAQ from '@/components/FAQ';
import SizeGuide from '@/components/SizeGuide';
import PageviewTracker from '@/components/PageviewTracker';

export const metadata: Metadata = {
  title: 'Maro Creaciones',
  description: 'Compra creaciones y diseños exclusivos de Maro Creaciones. Envíos a toda Colombia.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Maro Creaciones — Diseños y creaciones exclusivas',
    description: 'Diseños y creaciones exclusivas. Envíos a toda Colombia.',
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
      <Hero />

      <TrustBand />

      <section id="catalogo" className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-16">
        <ProductGrid products={products} categories={categories} />
      </section>

      <SizeGuide />

      <FAQ />

      <section id="contacto" className="border-t border-gray-100 py-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-black flex items-center justify-center shrink-0">
              <span className="text-[10px] font-black tracking-tighter text-black">MC</span>
            </div>
            <div>
              <p className="text-sm text-black italic" style={{ fontFamily: 'var(--font-dm-serif)' }}>
                Maro Creaciones
              </p>
              <p className="text-[10px] uppercase tracking-widest text-brand-600 font-semibold">
                Creaciones exclusivas
              </p>
            </div>
          </div>
          <div className="flex flex-col items-center sm:items-end gap-2">

            <a
              href="/admin"
              className="text-[10px] uppercase tracking-widest text-gray-400 hover:text-black transition-colors"
            >
              Administración
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
