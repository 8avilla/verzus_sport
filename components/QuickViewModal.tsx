'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Product } from '@/types';
import { TEAM_BY_SLUG } from '@/lib/brand';
import { useCart } from '@/components/CartProvider';
import { usePopup } from '@/components/PopupProvider';
import { trackEvent } from '@/lib/sessionId';
import { getAvailableStock, hasVariantStockMap } from '@/lib/variant-stock';

interface QuickViewModalProps {
  product: Product;
  initialSelections: Record<string, string>;
  onClose: () => void;
}

export default function QuickViewModal({ product, initialSelections, onClose }: QuickViewModalProps) {
  const { addItem, openSidebar } = useCart();
  const { openPopup } = usePopup();
  const [selections, setSelections] = useState<Record<string, string>>(initialSelections);
  const [imgIdx, setImgIdx] = useState(0);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const team = TEAM_BY_SLUG[product.category];
  const images = product.images ?? [];
  const groups = product.variantGroups ?? [];
  const avail = getAvailableStock(product, selections);
  const isVariantOut = avail !== null && avail <= 0;
  const isDisabled = product.soldOut || isVariantOut;
  const usesVariantStock = product.stockTracked && hasVariantStockMap(product);

  function handleAdd() {
    if (isDisabled) return;
    const doAdd = () => {
      addItem(product, Object.keys(selections).length > 0 ? selections : undefined);
      onClose();
      openSidebar();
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label={`Vista rápida: ${product.name}`}
    >
      <div className="relative bg-white rounded-2xl overflow-hidden shadow-2xl w-full max-w-3xl max-h-[90dvh] overflow-y-auto grid grid-cols-1 md:grid-cols-12 animate-fade-up border border-neutral-200">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista rápida"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-lg bg-white/95 hover:bg-[#090b0e] hover:text-white text-neutral-700 flex items-center justify-center transition-colors shadow-sm cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Imagen 3:4 alineada arriba */}
        <div className="md:col-span-6 bg-[#f4f5f7] flex flex-col">
          <div className="relative aspect-[3/4] w-full">
            {images[imgIdx] ? (
              <Image
                src={images[imgIdx]}
                alt={product.name}
                fill
                sizes="(max-width: 768px) 90vw, 380px"
                className="object-cover object-top"
              />
            ) : (
              <div className="w-full h-full bg-neutral-100" />
            )}
            {product.freeShipping && !product.soldOut && (
              <span className="absolute top-3 left-3 bg-emerald-600 text-white text-xs font-semibold px-2.5 py-1 rounded-md shadow-xs">
                Envío gratis
              </span>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 p-3 bg-white border-t border-neutral-100 overflow-x-auto scrollbar-none">
              {images.map((src, i) => (
                <button
                  key={src + i}
                  type="button"
                  onClick={() => setImgIdx(i)}
                  className={`relative w-12 h-14 rounded-md overflow-hidden border shrink-0 cursor-pointer transition-opacity ${
                    i === imgIdx ? 'border-[#090b0e] ring-1 ring-[#090b0e]' : 'border-neutral-200 opacity-60 hover:opacity-100'
                  }`}
                >
                  <Image src={src} alt="" fill sizes="48px" className="object-cover object-top" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="md:col-span-6 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <span className="text-xs font-semibold text-[#8c6a1b] capitalize">
                {team?.name ?? product.category}
              </span>
              <span className="text-neutral-300">·</span>
              <span className="text-[11px] bg-[#090b0e] text-[#e5d29c] px-2 py-0.5 rounded-md font-semibold">
                Diseño propio · No oficial
              </span>
            </div>

            <h3
              className="text-3xl uppercase font-extrabold text-[#090b0e] leading-[0.98]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {product.name}
            </h3>

            <p
              className="text-3xl font-extrabold text-[#090b0e] tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              ${product.price.toLocaleString('es-CO')}
              <span className="text-xs font-sans font-semibold text-neutral-500 ml-1.5">COP</span>
            </p>

            {product.description && (
              <p className="text-sm text-neutral-600 leading-relaxed">
                {product.description}
              </p>
            )}

            {/* Variantes */}
            {groups.length > 0 && (
              <div className="space-y-3 pt-1">
                {groups.map((group) => (
                  <div key={group.name} className="space-y-1.5">
                    <p className="text-xs text-neutral-600 font-semibold">
                      {group.name}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {group.options.map((opt) => {
                        const optStock = usesVariantStock
                          ? getAvailableStock(product, { ...selections, [group.name]: opt })
                          : null;
                        const optOut = optStock !== null && optStock <= 0;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSelections((prev) => ({ ...prev, [group.name]: opt }))}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                              selections[group.name] === opt
                                ? optOut
                                  ? 'border-neutral-300 bg-neutral-200 text-neutral-500 line-through'
                                  : 'border-[#090b0e] bg-[#090b0e] text-white'
                                : optOut
                                  ? 'border-neutral-200 text-neutral-400 line-through'
                                  : 'border-neutral-300 text-neutral-700 hover:border-[#090b0e]'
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

            {avail !== null && !product.soldOut && (
              <p className={`text-xs font-semibold ${avail === 0 ? 'text-red-600' : avail <= 3 ? 'text-amber-700' : 'text-emerald-700'}`}>
                {avail === 0
                  ? 'Sin stock en esta combinación'
                  : avail === 1
                    ? 'Última unidad disponible en esta talla'
                    : `${avail} unidades disponibles para despacho inmediato`}
              </p>
            )}
          </div>

          <div className="space-y-2.5 pt-3 border-t border-neutral-200">
            <button
              type="button"
              onClick={handleAdd}
              disabled={isDisabled}
              className={`w-full py-3.5 rounded-lg text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                isDisabled
                  ? 'bg-neutral-100 text-neutral-400'
                  : 'bg-[#090b0e] hover:bg-[#181c22] text-white'
              }`}
            >
              {product.soldOut ? 'Agotado' : isVariantOut ? 'Talla agotada' : 'Añadir al carrito'}
            </button>
            <Link
              href={`/producto/${product.id}`}
              onClick={onClose}
              className="block text-center text-sm text-neutral-600 hover:text-[#090b0e] font-semibold py-1 transition-colors"
            >
              Ver ficha completa y guía de tallas →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
