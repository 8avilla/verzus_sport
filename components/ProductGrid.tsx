'use client';

import { useState, useMemo, useEffect, useSyncExternalStore } from 'react';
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

const FILTER_CHANGE_EVENT = 'verzus-catalog-filter-change';

function subscribeUrlSearch(callback: () => void) {
  window.addEventListener('popstate', callback);
  window.addEventListener(FILTER_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener(FILTER_CHANGE_EVENT, callback);
  };
}

function getUrlSearchSnapshot() {
  return window.location.search;
}

function getServerSearchSnapshot() {
  return '';
}

function updateUrlParams(updates: Record<string, string | null>) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(updates)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const qs = params.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
  window.dispatchEvent(new Event(FILTER_CHANGE_EVENT));
}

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
  const urlSearch = useSyncExternalStore(
    subscribeUrlSearch,
    getUrlSearchSnapshot,
    getServerSearchSnapshot
  );

  const urlState = useMemo(() => {
    const params = new URLSearchParams(urlSearch);
    const catParam = params.get('equipo');
    const sizeParam = params.get('talla');
    const cutParam = params.get('corte');
    const ordParam = params.get('orden');
    const qParam = params.get('q') ?? '';

    const cat =
      catParam && (catParam === 'todos' || categories.some((c) => c.slug === catParam))
        ? catParam
        : 'todos';
    const size =
      sizeParam && (SIZE_FILTERS as readonly string[]).includes(sizeParam)
        ? sizeParam
        : 'todas';
    const cut =
      cutParam && (CUT_FILTERS as readonly string[]).includes(cutParam)
        ? cutParam
        : 'todos';
    const sort: SortOption =
      ordParam === 'price_asc' || ordParam === 'price_desc' ? ordParam : 'featured';

    return { cat, size, cut, sort, q: qParam };
  }, [urlSearch, categories]);

  // Estado local solo para escritura fluida en el buscador, sincronizado con debounce a la URL
  const [draftQuery, setDraftQuery] = useState<string | null>(null);
  const query = draftQuery ?? urlState.q;

  useEffect(() => {
    if (draftQuery === null) return;
    const trimmed = draftQuery.trim();
    const timer = setTimeout(() => {
      updateUrlParams({ q: trimmed || null });
    }, 250);
    return () => clearTimeout(timer);
  }, [draftQuery]);

  const activeCat = urlState.cat;
  const activeSize = urlState.size;
  const activeCut = urlState.cut;
  const sort = urlState.sort;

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

  const hasActiveFilters =
    activeCat !== 'todos' || activeSize !== 'todas' || activeCut !== 'todos' || query.trim() !== '';

  function resetFilters() {
    setDraftQuery('');
    updateUrlParams({ equipo: null, talla: null, corte: null, q: null });
  }

  const allFilters = [
    { label: 'Todos', value: 'todos' },
    ...categories.map((c) => ({ label: c.name, value: c.slug })),
  ];

  return (
    <section className="flex flex-col gap-6 sm:gap-8">
      {/* Cabecera directa con H2 + búsqueda y orden */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-200 pb-5">
        <div className="flex items-baseline gap-3">
          <h2 className="text-4xl sm:text-5xl uppercase font-extrabold text-[#090b0e] leading-none">
            Colección
          </h2>
          <span className="text-sm text-neutral-500 font-medium tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'camiseta' : 'camisetas'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <input
              id="catalog-search"
              type="search"
              value={query}
              onChange={(e) => setDraftQuery(e.target.value)}
              placeholder="Buscar camiseta o equipo"
              aria-label="Buscar camiseta o equipo"
              className="w-full sm:w-60 text-base sm:text-sm border border-neutral-300 rounded-lg pl-9 pr-8 py-2 bg-white text-[#090b0e] placeholder:text-neutral-400 focus:outline-none focus:border-[#090b0e] focus:ring-2 focus:ring-[#090b0e]/10"
            />
            <svg
              className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setDraftQuery('');
                  updateUrlParams({ q: null });
                }}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-neutral-400 hover:text-[#090b0e] flex items-center justify-center cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <select
            value={sort}
            onChange={(e) => {
              const next = e.target.value as SortOption;
              updateUrlParams({ orden: next === 'featured' ? null : next });
            }}
            aria-label="Ordenar productos"
            className="text-base sm:text-sm font-medium border border-neutral-300 rounded-lg px-3 py-2 bg-white text-[#090b0e] focus:outline-none focus:border-[#090b0e] focus:ring-2 focus:ring-[#090b0e]/10 cursor-pointer shrink-0"
          >
            <option value="featured">Destacados</option>
            <option value="price_asc">Menor precio</option>
            <option value="price_desc">Mayor precio</option>
          </select>
        </div>
      </div>

      {/* Controles de filtrado ágiles con scroll horizontal en móvil */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Pestañas de equipo */}
        <div
          role="tablist"
          aria-label="Filtrar por equipo"
          className="flex items-center gap-1 p-1 rounded-lg bg-neutral-200/75 overflow-x-auto scrollbar-none max-w-full self-start"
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
                onClick={() => updateUrlParams({ equipo: f.value === 'todos' ? null : f.value })}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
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

        {/* Controles segmentados de Corte y Talla en una sola fila deslizable en móvil */}
        <div className="flex items-center gap-3 overflow-x-auto scrollbar-none pb-0.5 lg:pb-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs sm:text-sm text-neutral-500 font-medium">Corte</span>
            <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5" role="group" aria-label="Filtrar por corte">
              {CUT_FILTERS.map((cut) => (
                <button
                  key={cut}
                  type="button"
                  onClick={() => updateUrlParams({ corte: cut === 'todos' ? null : cut })}
                  className={`px-3 py-1 rounded-md text-xs sm:text-sm font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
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

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs sm:text-sm text-neutral-500 font-medium">Talla</span>
            <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5" role="group" aria-label="Filtrar por talla">
              {SIZE_FILTERS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateUrlParams({ talla: sz === 'todas' ? null : sz })}
                  className={`px-2.5 py-1 rounded-md text-xs sm:text-sm font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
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

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="shrink-0 text-xs sm:text-sm font-semibold text-[#8c6a1b] hover:text-[#090b0e] underline underline-offset-4 whitespace-nowrap cursor-pointer pl-1"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {filtered.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3.5 sm:gap-x-5 gap-y-7 sm:gap-y-10">
          {filtered.map((product, i) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={i < 4}
              delay={Math.min(i, 7) * 45}
            />
          ))}
        </div>
      ) : (
        <div className="py-16 px-4 text-center space-y-3 bg-white rounded-xl border border-neutral-200">
          <p className="text-neutral-600 text-base font-medium">
            No encontramos camisetas con estos filtros
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#090b0e] hover:bg-[#181c22] text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            Restablecer filtros
          </button>
        </div>
      )}
    </section>
  );
}
