import type { Metadata } from 'next';
import { getActiveProducts, getCategories } from '@/lib/store-data';
import { BRAND } from '@/lib/brand';
import Hero from '@/components/Hero';
import ProductGrid from '@/components/ProductGrid';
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
      <Hero />

      <section id="catalogo" className="max-w-7xl mx-auto w-full px-5 sm:px-6 py-16 sm:py-20">
        <ProductGrid products={products} categories={categories} />
      </section>

      <Reveal>
        <SizeGuide />
      </Reveal>

      <Reveal>
        <FAQ />
      </Reveal>

      <section id="contacto" className="border-t border-neutral-200 bg-[#090b0e] text-white py-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md border border-[#c8a44d]/60 flex items-center justify-center shrink-0">
              <span className="text-[10px] font-black tracking-tighter text-[#c8a44d]">VS</span>
            </div>
            <div>
              <p className="text-base uppercase tracking-wider text-white font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                {BRAND.name}
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#c8a44d] font-semibold">
                {BRAND.tagline}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-neutral-400 text-center max-w-md">
            {BRAND.disclaimer}
          </p>
          <div className="flex flex-col items-center sm:items-end gap-2">
            <a
              href="/admin"
              className="text-[10px] uppercase tracking-widest text-neutral-400 hover:text-white transition-colors"
            >
              Administración
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
