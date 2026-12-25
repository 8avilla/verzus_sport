'use client';

import Image from 'next/image';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useState, useRef, useEffect } from 'react';
import { Product } from '@/types';
import { TEAM_BY_SLUG } from '@/lib/brand';
import { useCart } from '@/components/CartProvider';
import { usePopup } from '@/components/PopupProvider';
import { trackEvent } from '@/lib/sessionId';
import { getAvailableStock, hasVariantStockMap, LOW_STOCK_THRESHOLD } from '@/lib/variant-stock';

const QuickViewModal = dynamic(() => import('@/components/QuickViewModal'), { ssr: false });

interface ProductCardProps {
  product: Product;
  priority?: boolean;
  delay?: number;
}

function initSelections(product: Product): Record<string, string> {
  const result: Record<string, string> = {};
  for (const group of product.variantGroups ?? []) {
    if (group.options.length > 0) result[group.name] = group.options[0];
  }
  return result;
}

export default function ProductCard({ product, priority = false, delay = 0 }: ProductCardProps) {
  const { addItem, openSidebar } = useCart();
  const { openPopup } = usePopup();
  const [selections, setSelections] = useState<Record<string, string>>(() => initSelections(product));
  const [added, setAdded] = useState(false);
  const [imgIdx, setImgIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [visible, setVisible] = useState(priority);
  const cardRef = useRef<HTMLElement>(null);
  const touchStartX = useRef<number | null>(null);

  const team = TEAM_BY_SLUG[product.category];
  const images = product.images ?? [];
  const hasMultiple = images.length > 1;
  const activeIdx = hasMultiple && hovered && imgIdx === 0 ? 1 : imgIdx;
  const currentImage = images[activeIdx] ?? '';

  useEffect(() => {
    if (priority) return;
    const el = cardRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold: 0.08 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [priority]);

  function prev(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    setImgIdx(i => (i - 1 + images.length) % images.length);
  }

  function next(e: React.MouseEvent) {
    e.stopPropagation();
    e.preventDefault();
    setImgIdx(i => (i + 1) % images.length);
  }

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null || !hasMultiple) return;
    const delta = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(delta) < 40) return;
    setImgIdx(i => delta > 0 ? (i + 1) % images.length : (i - 1 + images.length) % images.length);
    touchStartX.current = null;
  }

  function triggerAdd(customSelections?: Record<string, string>) {
    const sel = customSelections ?? selections;
    const availForSel = getAvailableStock(product, sel);
    if (product.soldOut || (availForSel !== null && availForSel <= 0)) return;

    const doAdd = () => {
      addItem(product, Object.keys(sel).length > 0 ? sel : undefined);
      openSidebar();
      setAdded(true);
      setTimeout(() => setAdded(false), 1500);
      trackEvent('add_to_cart', {
        productId: product.id,
        productName: product.name,
        category: product.category,
        price: product.price,
      });
    };
    if (product.showPopup && product.popupImage) {
      openPopup(doAdd, product.popupImage);
    } else {
      doAdd();
    }
  }

  const groups = product.variantGroups ?? [];
  const avail = getAvailableStock(product, selections);
  const isVariantOut = avail !== null && avail <= 0;
  const isDisabled = product.soldOut || isVariantOut;
  const isLowStock = !isDisabled && avail !== null && avail > 0 && avail <= LOW_STOCK_THRESHOLD;
  const usesVariantStock = product.stockTracked && hasVariantStockMap(product);

  return (
    <article
      ref={cardRef}
      style={{ animationDelay: `${delay}ms` }}
      className={`group relative flex flex-col h-full rounded-xl overflow-hidden bg-white border border-neutral-200 hover:border-neutral-400 hover:shadow-md transition-all duration-200 ${
        visible ? 'animate-fade-up' : 'opacity-0'
      }`}
    >
      {/* Imagen editorial 3:4 alineada arriba (object-top) */}
      <Link
        href={`/producto/${product.id}`}
        className="block relative aspect-[3/4] overflow-hidden bg-[#f2f4f7] shrink-0"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {currentImage ? (
          <Image
            src={currentImage}
            alt={product.name}
            fill
            className="object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            priority={priority}
          />
        ) : (
          <div className="w-full h-full bg-neutral-100" />
        )}

        {/* Badges superiores */}
        {!product.soldOut && product.freeShipping && (
          <div className="absolute top-2.5 left-2.5 bg-emerald-600 text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-md shadow-xs">
            Envío gratis
          </div>
        )}

        {isLowStock && avail !== null && (
          <div className={`absolute top-2.5 right-2.5 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md shadow-xs ${
            avail <= 2 ? 'bg-red-600' : 'bg-amber-600'
          }`}>
            {avail <= 2 ? `Último${avail === 1 ? '' : 's'} ${avail}` : `Solo ${avail}`}
          </div>
        )}
        {!isDisabled && product.lastUnits && !isLowStock && (
          <div className="absolute top-2.5 right-2.5 bg-amber-600 text-white text-[11px] font-semibold px-2 py-0.5 rounded-md shadow-xs">
            Últimas unidades
          </div>
        )}

        {/* Agotado */}
        {product.soldOut && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <span className="bg-white text-[#090b0e] text-xs font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-md">
              Agotado
            </span>
          </div>
        )}

        {/* Vista rápida discreta solo en hover desktop (sin duplicar los selectores de abajo) */}
        {!product.soldOut && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setQuickOpen(true);
            }}
            className="hidden lg:inline-flex items-center gap-1.5 absolute bottom-3 left-1/2 -translate-x-1/2 bg-[#090b0e]/90 hover:bg-[#090b0e] text-white backdrop-blur-xs text-xs font-semibold px-3.5 py-2 rounded-lg opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 shadow-lg cursor-pointer whitespace-nowrap z-10"
          >
            <svg className="w-3.5 h-3.5 text-[#e5d29c]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            Vista rápida
          </button>
        )}

        {/* Flechas solo en desktop hover */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Imagen anterior"
              className="hidden lg:flex absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow-sm text-base font-medium cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Imagen siguiente"
              className="hidden lg:flex absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow-sm text-base font-medium cursor-pointer"
            >
              ›
            </button>

            {/* Indicadores discretos en móvil */}
            <div className="lg:hidden absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-full bg-black/35 backdrop-blur-xs" aria-hidden="true">
              {images.slice(0, 5).map((_, idx) => (
                <span
                  key={idx}
                  className={`rounded-full transition-all ${
                    idx === activeIdx ? 'w-3 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/55'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </Link>

      {/* Información limpia */}
      <div className="flex-1 flex flex-col p-3 sm:p-4 gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] sm:text-xs font-medium text-neutral-500 capitalize truncate">
            {team?.name ?? product.category.replace(/-/g, ' ')}
          </p>
          <span className="text-sm sm:text-base font-bold text-[#090b0e] tabular-nums shrink-0">
            ${product.price.toLocaleString('es-CO')}
          </span>
        </div>

        <Link href={`/producto/${product.id}`} className="hover:text-neutral-600 transition-colors duration-150">
          <h3 className="text-sm sm:text-base font-semibold text-[#090b0e] leading-snug line-clamp-2 min-h-[2.5rem] sm:min-h-[2.75rem]">
            {product.name}
          </h3>
        </Link>

        {/* Variantes compactas con radio consistente rounded-md */}
        {groups.length > 0 && (
          <div className="flex flex-col gap-1.5 mt-auto pt-1">
            {groups.map(group => (
              <div key={group.name} className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-neutral-500 font-medium shrink-0">{group.name}</span>
                <div className="inline-flex flex-wrap justify-end gap-1">
                  {group.options.map(opt => {
                    const optStock = usesVariantStock
                      ? getAvailableStock(product, { ...selections, [group.name]: opt })
                      : null;
                    const optOut = optStock !== null && optStock <= 0;
                    const selected = selections[group.name] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSelections(prev => ({ ...prev, [group.name]: opt }))}
                        className={`px-2 py-0.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors duration-150 cursor-pointer ${
                          selected
                            ? optOut
                              ? 'bg-neutral-200 text-neutral-500 line-through'
                              : 'bg-[#090b0e] text-white'
                            : optOut
                              ? 'text-neutral-400 line-through bg-neutral-50'
                              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CTA */}
      <div className="px-3 pb-3 sm:px-4 sm:pb-4 space-y-1.5">
        {avail !== null && !product.soldOut && avail > 0 && avail <= LOW_STOCK_THRESHOLD && (
          <p className="text-[11px] sm:text-xs font-semibold text-amber-700 text-center">
            {avail === 1 ? 'Última unidad en esta selección' : `Solo ${avail} disponibles`}
          </p>
        )}
        <button
          type="button"
          onClick={() => triggerAdd()}
          disabled={isDisabled}
          className={`w-full py-2.5 text-xs sm:text-sm font-bold rounded-lg transition-colors duration-150 select-none cursor-pointer disabled:cursor-not-allowed ${
            isDisabled
              ? 'bg-neutral-100 text-neutral-400'
              : added
                ? 'bg-[#c8a44d] text-[#090b0e] btn-cart-added'
                : 'bg-[#090b0e] hover:bg-[#181c22] text-white'
          }`}
        >
          {product.soldOut ? 'Agotado' : isVariantOut ? 'Sin talla' : added ? 'Añadido al carrito' : 'Añadir al carrito'}
        </button>
      </div>

      {quickOpen && (
        <QuickViewModal
          product={product}
          initialSelections={selections}
          onClose={() => setQuickOpen(false)}
        />
      )}
    </article>
  );
}
