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
  const sizeGroup = groups.find(g => g.name.toLowerCase().includes('talla'));
  const avail = getAvailableStock(product, selections);
  const isVariantOut = avail !== null && avail <= 0;
  const isDisabled = product.soldOut || isVariantOut;
  const isLowStock = !isDisabled && avail !== null && avail > 0 && avail <= LOW_STOCK_THRESHOLD;
  const usesVariantStock = product.stockTracked && hasVariantStockMap(product);

  return (
    <article
      ref={cardRef}
      style={{ animationDelay: `${delay}ms` }}
      className={`group relative flex flex-col h-full rounded-xl overflow-hidden bg-white border border-neutral-200 hover:border-neutral-400 transition-colors duration-200 ${
        visible ? 'animate-fade-up' : 'opacity-0'
      }`}
    >
      {/* Imagen limpia */}
      <Link
        href={`/producto/${product.id}`}
        className="block relative aspect-square overflow-hidden bg-[#f2f4f7] shrink-0"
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
            className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            priority={priority}
          />
        ) : (
          <div className="w-full h-full bg-neutral-100" />
        )}

        {/* Quick-Add por talla en desktop hover */}
        {!product.soldOut && sizeGroup && sizeGroup.options.length > 0 && (
          <div
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
            className="hidden lg:flex flex-col gap-1.5 absolute inset-x-2.5 bottom-2.5 bg-[#090b0e]/92 backdrop-blur-sm rounded-lg p-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-opacity duration-200 z-10"
          >
            <div className="flex items-center justify-between text-xs text-neutral-300 font-medium px-0.5">
              <span>Añadir talla</span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setQuickOpen(true);
                }}
                className="text-[#e5d29c] hover:underline cursor-pointer"
              >
                Vista rápida
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {sizeGroup.options.slice(0, 4).map((opt) => {
                const optSel = { ...selections, [sizeGroup.name]: opt };
                const optStock = usesVariantStock ? getAvailableStock(product, optSel) : null;
                const optOut = optStock !== null && optStock <= 0;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={optOut}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelections(optSel);
                      triggerAdd(optSel);
                    }}
                    className={`py-1 rounded-sm text-xs font-bold transition-colors duration-150 ${
                      optOut
                        ? 'bg-white/10 text-neutral-500 line-through cursor-not-allowed'
                        : 'bg-white text-[#090b0e] hover:bg-[#c8a44d] cursor-pointer'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Agotado */}
        {product.soldOut && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <span className="bg-white text-[#090b0e] text-xs font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-sm">
              Agotado
            </span>
          </div>
        )}

        {/* Estado semántico de stock */}
        {isLowStock && avail !== null && (
          <div className={`absolute top-2.5 right-2.5 text-white text-xs font-semibold px-2 py-0.5 rounded-sm ${
            avail <= 2 ? 'bg-red-600' : 'bg-amber-600'
          }`}>
            {avail <= 2 ? `Último${avail === 1 ? '' : 's'} ${avail}` : `Solo ${avail}`}
          </div>
        )}
        {!isDisabled && product.lastUnits && !isLowStock && (
          <div className="absolute top-2.5 right-2.5 bg-amber-600 text-white text-xs font-semibold px-2 py-0.5 rounded-sm">
            Últimas unidades
          </div>
        )}

        {hasMultiple && (
          <>
            <button
              onClick={prev}
              aria-label="Imagen anterior"
              className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-150 shadow-sm text-base font-medium cursor-pointer"
            >
              ‹
            </button>
            <button
              onClick={next}
              aria-label="Imagen siguiente"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-150 shadow-sm text-base font-medium cursor-pointer"
            >
              ›
            </button>
          </>
        )}
      </Link>

      {/* Información tipográfica limpia */}
      <div className="flex-1 flex flex-col p-4 gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-xs font-medium text-neutral-500 capitalize">
            {team?.name ?? product.category.replace(/-/g, ' ')}
          </p>
          <span className="text-base font-bold text-[#090b0e] tabular-nums">
            ${product.price.toLocaleString('es-CO')}
          </span>
        </div>

        <Link href={`/producto/${product.id}`} className="hover:text-neutral-600 transition-colors duration-150">
          <h3 className="text-base font-semibold text-[#090b0e] leading-snug line-clamp-2 min-h-[2.75rem]">
            {product.name}
          </h3>
        </Link>

        {/* Variantes con controles segmentados */}
        <div className="flex flex-col gap-2 mt-1">
          {groups.map(group => (
            <div key={group.name} className="flex items-center justify-between gap-2">
              <span className="text-xs text-neutral-500 font-medium shrink-0">{group.name}</span>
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
                      className={`px-2 py-0.5 text-xs font-semibold rounded-sm transition-colors duration-150 cursor-pointer ${
                        selected
                          ? optOut
                            ? 'bg-neutral-200 text-neutral-500 line-through'
                            : 'bg-[#090b0e] text-white'
                          : optOut
                            ? 'text-neutral-300 line-through'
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
      </div>

      {/* CTA */}
      <div className="px-4 pb-4 space-y-2">
        {avail !== null && !product.soldOut && avail > 0 && avail <= LOW_STOCK_THRESHOLD && (
          <p className="text-xs font-semibold text-amber-700 text-center">
            {avail === 1 ? 'Última unidad en esta selección' : `Solo ${avail} disponibles en esta selección`}
          </p>
        )}
        <button
          type="button"
          onClick={() => triggerAdd()}
          disabled={isDisabled}
          className={`w-full py-2.5 text-sm font-bold rounded-lg transition-colors duration-150 select-none cursor-pointer disabled:cursor-not-allowed ${
            isDisabled
              ? 'bg-neutral-100 text-neutral-400'
              : added
                ? 'bg-[#c8a44d] text-[#090b0e] btn-cart-added'
                : 'bg-[#090b0e] hover:bg-[#1a1f27] text-white'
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
