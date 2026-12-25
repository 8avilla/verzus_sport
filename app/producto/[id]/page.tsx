import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getActiveProducts, getProduct } from '@/lib/store-data';
import AddToCart from './AddToCart';
import ProductGallery from './ProductGallery';
import ProductTabs from './ProductTabs';
import ProductViewTracker from './ProductViewTracker';
import ProductCard from '@/components/ProductCard';
import { BRAND, TEAM_BY_SLUG } from '@/lib/brand';

const SITE_URL = BRAND.siteUrl;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) return { title: 'Producto no encontrado' };

  const ogImage = product.images[0] ?? `${SITE_URL}${BRAND.logo}`;
  const url = `${SITE_URL}/producto/${id}`;

  return {
    title: product.name,
    description: product.description
      ? `${product.description} — $${product.price.toLocaleString('es-CO')} COP. Envíos a toda Colombia.`
      : `Compra ${product.name} de ${BRAND.name} — $${product.price.toLocaleString('es-CO')} COP. Envíos a toda Colombia.`,
    alternates: { canonical: url },
    openGraph: {
      title: `${product.name} — ${BRAND.name}`,
      description: `Compra ${product.name} por $${product.price.toLocaleString('es-CO')} COP. Envíos a toda Colombia.`,
      url,
      images: [{ url: ogImage, alt: product.name }],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${product.name} — ${BRAND.name}`,
      images: [ogImage],
    },
  };
}

export default async function ProductoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, allProducts] = await Promise.all([
    getProduct(id),
    getActiveProducts().catch(() => []),
  ]);
  if (!product || !product.active) notFound();

  const team = TEAM_BY_SLUG[product.category];
  const categoryLabel = team?.name ?? product.category.replace(/-/g, ' ');
  const categoryHref = team ? `/equipo/${team.slug}` : '/#catalogo';

  // Productos relacionados: priorizar misma categoría (ej. pareja hombre/mujer), completar hasta 4
  const others = allProducts.filter((p) => p.id !== product.id && !p.soldOut);
  const sameCategory = others.filter((p) => p.category === product.category);
  const differentCategory = others.filter((p) => p.category !== product.category);
  const related = [...sameCategory, ...differentCategory].slice(0, 4);

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description || `${product.name} de ${BRAND.name}`,
    image: product.images,
    brand: { '@type': 'Brand', name: BRAND.name },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'COP',
      price: product.price,
      availability: product.soldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      url: `${SITE_URL}/producto/${id}`,
      seller: { '@type': 'Organization', name: BRAND.name },
    },
    ...(product.images[0] && { thumbnailUrl: product.images[0] }),
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Inicio', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: categoryLabel, item: `${SITE_URL}${categoryHref}` },
      { '@type': 'ListItem', position: 3, name: product.name, item: `${SITE_URL}/producto/${id}` },
    ],
  };

  return (
    <>
      <ProductViewTracker productId={product.id} productName={product.name} category={product.category} price={product.price} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />

      <main className="flex-1 bg-white pb-24 lg:pb-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-6 sm:py-10">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-2 text-xs text-neutral-500 mb-6 sm:mb-8" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-[#090b0e] transition-colors">Inicio</Link>
            <span aria-hidden="true">/</span>
            <Link href={categoryHref} className="hover:text-[#090b0e] transition-colors capitalize">{categoryLabel}</Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#090b0e] font-medium truncate max-w-[200px] sm:max-w-xs">{product.name}</span>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 items-start">
            {/* Galería */}
            <ProductGallery
              images={product.images}
              name={product.name}
              freeShipping={product.freeShipping}
            />

            {/* Info */}
            <div className="flex flex-col gap-6 lg:sticky lg:top-24">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Link
                    href={categoryHref}
                    className="text-xs font-semibold text-[#8c6a1b] hover:underline capitalize"
                  >
                    {categoryLabel}
                  </Link>
                  <span className="text-neutral-300">·</span>
                  <span className="inline-flex items-center gap-1.5 bg-[#090b0e] text-[#e5d29c] border border-[#c8a44d]/40 text-[11px] font-semibold px-2.5 py-0.5 rounded-md">
                    Diseño propio · No oficial
                  </span>
                </div>
                <h1
                  className="text-4xl sm:text-5xl uppercase font-extrabold text-[#090b0e] leading-[0.96] mb-3"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {product.name}
                </h1>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <p
                    className="text-4xl font-extrabold text-[#090b0e] tabular-nums"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    ${product.price.toLocaleString('es-CO')}
                    <span className="text-xs font-sans font-semibold text-neutral-500 ml-1.5">COP</span>
                  </p>
                  {product.freeShipping && (
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                      Incluye envío gratis
                    </span>
                  )}
                </div>
              </div>

              <div id="add-to-cart-section">
                <AddToCart product={product} />
              </div>

              {/* Sellos de confianza */}
              <div className="pt-5 border-t border-neutral-200 grid grid-cols-2 gap-3.5 text-xs text-neutral-700">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-[#c8a44d] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                  </svg>
                  Diseño propio · No oficial
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-[#c8a44d] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
                  </svg>
                  Envío a toda Colombia
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-[#c8a44d] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                  </svg>
                  Nequi, PSE y Tarjetas (Bold)
                </div>
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-[#c8a44d] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" />
                  </svg>
                  Cambios de talla en 5 días
                </div>
              </div>

              <ProductTabs description={product.description} />

              <Link
                href="/#catalogo"
                className="text-sm font-medium text-neutral-600 hover:text-[#090b0e] transition-colors inline-flex items-center gap-1"
              >
                ← Ver toda la colección
              </Link>
            </div>
          </div>

          {/* Productos relacionados */}
          {related.length > 0 && (
            <section className="mt-16 pt-12 border-t border-neutral-200">
              <div className="flex items-end justify-between gap-4 mb-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8c6a1b] mb-1">
                    Completa tu pedido
                  </p>
                  <h2 className="text-3xl sm:text-4xl uppercase font-extrabold text-[#090b0e] leading-none">
                    También te puede gustar
                  </h2>
                </div>
                <Link
                  href="/#catalogo"
                  className="text-sm font-semibold text-neutral-600 hover:text-[#090b0e] transition-colors shrink-0"
                >
                  Ver catálogo →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3.5 sm:gap-x-5 gap-y-7">
                {related.map((item, i) => (
                  <ProductCard key={item.id} product={item} delay={i * 45} />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
