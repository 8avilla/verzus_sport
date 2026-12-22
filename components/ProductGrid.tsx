'use client';

import { useState, useMemo } from 'react';
import { Product, CategoryDoc } from '@/types';
import { TEAM_BY_SLUG } from '@/lib/brand';
import ProductCard from '@/components/ProductCard';
import { getAvailableStock, hasVariantStockMap } from '@/lib/variant-stock';

interface ProductGridProps {
  products: Product[];
  categories: CategoryDoc[];
}

type SortOption = 'featured' | 'price_asc' | 'price_desc';
const SIZE_FILTERS = ['todas', 'S', 'M', 'L', 'XL'] as const;
const CUT_FILTERS = ['todos', 'Hombre', 'Mujer'] as const;

function hasSizeAvailable(product: Product, size: string): boolean {
  if (product.soldOut) return false;
  const groups = product.variantGroups ?? [];
  const sizeGroup = groups.find((g) => g.name.toLowerCase().includes('talla'));
  if (!sizeGroup || !sizeGroup.options.includes(size)) return false;

  if (!product.stockTracked || !hasVariantStockMap(product)) return true;

  const otherGroups = groups.filter((g) => g !== sizeGroup);
  if (otherGroups.length === 0) {
    const avail = getAvailableStock(product, { [sizeGroup.name]: size });
    return avail === null || avail > 0;
  }

  return otherGroups[0].options.some((opt) => {
    const avail = getAvailableStock(product, {
      [sizeGroup.name]: size,
      [otherGroups[0].name]: opt,
    });
    return avail === null || avail > 0;
  });
}

function hasCutOption(product: Product, cut: string): boolean {
  const groups = product.variantGroups ?? [];
  return groups.some(
    (g) =>
      g.name.toLowerCase().includes('corte') &&
      g.options.some((o) => o.toLowerCase() === cut.toLowerCase())
  );
}

export default function ProductGrid({ products, categories }: ProductGridProps) {
  const [activeCat, setActiveCat] = useState('todos');
  const [activeSize, setActiveSize] = useState<string>('todas');
  const [activeCut, setActiveCut] = useState<string>('todos');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortOption>('featured');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = activeCat === 'todos' ? products : products.filter((p) => p.category === activeCat);
    if (activeSize !== 'todas') {
      list = list.filter((p) => hasSizeAvailable(p, activeSize));
    }
    if (activeCut !== 'todos') {
      list = list.filter((p) => hasCutOption(p, activeCut));
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (TEAM_BY_SLUG[p.category]?.name.toLowerCase().includes(q) ?? false)
      );
    }
    if (sort === 'price_asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sort === 'price_desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, activeCat, activeSize, activeCut, query, sort]);

  const allFilters = [
    { label: 'Todos', value: 'todos' },
    ...categories.map((c) => ({ label: c.name, value: c.slug })),
  ];

  return (
    <section className="flex flex-col gap-8">
      {/* Cabecera directa con H2 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-200 pb-5">
        <div className="flex items-baseline gap-3">
          <h2 className="text-4xl sm:text-5xl uppercase font-extrabold text-[#090b0e] leading-none">
            Colección
          </h2>
          <span className="text-sm text-neutral-500 font-medium tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'camiseta' : 'camisetas'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar camiseta o equipo"
              aria-label="Buscar camiseta o equipo"
              className="w-52 sm:w-60 text-sm border border-neutral-300 rounded-lg pl-9 pr-3 py-2 bg-white text-[#090b0e] placeholder:text-neutral-400 focus:outline-none focus:border-[#090b0e]"
            />
            <svg
              className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            aria-label="Ordenar productos"
            className="text-sm font-medium border border-neutral-300 rounded-lg px-3 py-2 bg-white text-[#090b0e] focus:outline-none focus:border-[#090b0e] cursor-pointer"
          >
            <option value="featured">Destacados</option>
            <option value="price_asc">Menor precio</option>
            <option value="price_desc">Mayor precio</option>
          </select>
        </div>
      </div>

      {/* Controles de filtrado conectados */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Pestañas de equipo */}
        <div
          role="tablist"
          aria-label="Filtrar por equipo"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-200/70 self-start"
        >
          {allFilters.map((f) => {
            const team = TEAM_BY_SLUG[f.value];
            const isActive = activeCat === f.value;
            return (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCat(f.value)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-[#090b0e] text-white shadow-xs'
                    : 'text-neutral-700 hover:text-[#090b0e]'
                }`}
              >
                {team && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: team.primary }}
                  />
                )}
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Controles segmentados de Corte y Talla */}
        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm text-neutral-500 font-medium">Corte</span>
            <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5" role="group" aria-label="Filtrar por corte">
              {CUT_FILTERS.map((cut) => (
                <button
                  key={cut}
                  type="button"
                  onClick={() => setActiveCut(cut)}
                  className={`px-3 py-1 rounded-md text-sm font-medium transition-colors duration-150 cursor-pointer ${
                    activeCut === cut
                      ? 'bg-[#090b0e] text-white'
                      : 'text-neutral-600 hover:text-[#090b0e]'
                  }`}
                >
                  {cut === 'todos' ? 'Todos' : cut}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-neutral-500 font-medium">Talla</span>
            <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5" role="group" aria-label="Filtrar por talla">
              {SIZE_FILTERS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setActiveSize(sz)}
                  className={`px-2.5 py-1 rounded-md text-sm font-medium transition-colors duration-150 cursor-pointer ${
                    activeSize === sz
                      ? 'bg-[#090b0e] text-white'
                      : 'text-neutral-600 hover:text-[#090b0e]'
                  }`}
                >
                  {sz === 'todas' ? 'Todas' : sz}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10">
          {filtered.map((product, i) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={i < 4}
              delay={Math.min(i, 7) * 50}
            />
          ))}
        </div>
      ) : (
        <div className="py-20 text-center space-y-3 bg-white rounded-xl border border-neutral-200">
          <p className="text-neutral-500 text-base font-medium">
            No encontramos camisetas con estos filtros
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveCat('todos');
              setActiveSize('todas');
              setActiveCut('todos');
              setQuery('');
            }}
            className="text-sm font-semibold underline text-[#090b0e] cursor-pointer"
          >
            Restablecer filtros
          </button>
        </div>
      )}
    </section>
  );
}
