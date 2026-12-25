import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getActiveProducts, getCategories } from '@/lib/store-data';
import { BRAND, TEAM_BY_SLUG, TEAMS } from '@/lib/brand';
import ProductCard from '@/components/ProductCard';
import PageviewTracker from '@/components/PageviewTracker';

export async function generateStaticParams() {
  return TEAMS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const team = TEAM_BY_SLUG[slug];
  if (!team) {
    const categories = await getCategories().catch(() => []);
    const cat = categories.find((c) => c.slug === slug);
    if (!cat) return { title: 'Equipo no encontrado' };
    return {
      title: `${cat.name} — Camisetas`,
      description: `Camisetas de ${cat.name} en ${BRAND.name}. Stock real por talla y envíos a toda Colombia.`,
      alternates: { canonical: `${BRAND.siteUrl}/equipo/${slug}` },
    };
  }

  return {
    title: `Camisetas ${team.name} (${team.city})`,
    description: `${team.tagline}. Camisetas con diseño original de autor inspiradas en ${team.name} en ${BRAND.name}. Productos no oficiales. Stock real por talla y envío asegurado.`,
    alternates: { canonical: `${BRAND.siteUrl}/equipo/${slug}` },
    openGraph: {
      title: `Camisetas ${team.name} — ${BRAND.name}`,
      description: `${team.tagline}. Diseños originales e independientes inspirados en ${team.name} (no oficiales).`,
      url: `${BRAND.siteUrl}/equipo/${slug}`,
    },
  };
}

export default async function EquipoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [products, categories] = await Promise.all([
    getActiveProducts().catch(() => []),
    getCategories().catch(() => []),
  ]);

  const team = TEAM_BY_SLUG[slug];
  const category = categories.find((c) => c.slug === slug);
  if (!team && !category) notFound();

  const teamName = team?.name ?? category?.name ?? slug;
  const teamProducts = products.filter((p) => p.category === slug);

  return (
    <main className="flex-1 w-full">
      <PageviewTracker />

      {/* Cabecera del equipo */}
      <section className="border-b border-neutral-200 bg-[#090b0e] text-white">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: team?.primary ?? '#c8a44d' }}
        />
        <div className="max-w-7xl mx-auto px-5 sm:px-6 py-10 sm:py-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <Link
              href="/#equipos"
              className="text-xs font-semibold text-neutral-400 hover:text-white transition-colors"
            >
              ← Todos los equipos
            </Link>
            <h1
              className="text-5xl sm:text-6xl uppercase font-extrabold text-white mt-3 leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {teamName}
            </h1>
            <p className="text-sm text-neutral-300 mt-2">
              {team ? `${team.city} · ${team.tagline} · Diseño propio no oficial` : 'Colección independiente de autor'}
            </p>
          </div>
          <p className="text-sm text-[#e5d29c] font-semibold tabular-nums">
            {teamProducts.length} {teamProducts.length === 1 ? 'referencia disponible' : 'referencias disponibles'}
          </p>
        </div>
      </section>

      {/* Productos */}
      <section className="max-w-7xl mx-auto px-5 sm:px-6 py-12">
        {teamProducts.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3.5 sm:gap-x-5 gap-y-7 sm:gap-y-10">
            {teamProducts.map((product, i) => (
              <ProductCard
                key={product.id}
                product={product}
                priority={i < 4}
                delay={Math.min(i, 7) * 45}
              />
            ))}
          </div>
        ) : (
          <div className="py-16 px-4 text-center border border-neutral-200 rounded-xl bg-white">
            <p className="text-base text-neutral-600 font-medium mb-4">
              Pronto llegarán nuevos diseños de {teamName}
            </p>
            <Link
              href="/#catalogo"
              className="inline-block px-6 py-3 rounded-lg text-sm font-bold bg-[#090b0e] text-white hover:bg-[#181c22] transition-colors"
            >
              Ver todo el catálogo
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
