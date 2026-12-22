'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Product } from '@/types';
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
      <div className="relative bg-white rounded-xl overflow-hidden shadow-2xl w-full max-w-3xl grid grid-cols-1 md:grid-cols-12 animate-fade-up border border-neutral-200">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista rápida"
          className="absolute top-3 right-3 z-10 w-8 h-8 rounded-md bg-white/90 hover:bg-[#090b0e] hover:text-white text-neutral-700 flex items-center justify-center transition-colors shadow-sm cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Imagen */}
        <div className="md:col-span-6 bg-[#f4f5f7] flex flex-col">
          <div className="relative aspect-square w-full">
            {images[imgIdx] ? (
              <Image
                src={images[imgIdx]}
                alt={product.name}
                fill
                sizes="(max-width: 768px) 90vw, 380px"
                className="object-cover"
              />
            ) : (
              <div className="w-full h-full bg-neutral-100" />
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 p-3 bg-white border-t border-neutral-100 overflow-x-auto">
              {images.map((src, i) => (
                <button
                  key={src + i}
                  type="button"
                  onClick={() => setImgIdx(i)}
                  className={`relative w-12 h-12 rounded-sm overflow-hidden border shrink-0 cursor-pointer ${
                    i === imgIdx ? 'border-[#090b0e]' : 'border-neutral-200 opacity-60 hover:opacity-100'
                  }`}
                >
                  <Image src={src} alt="" fill sizes="48px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div className="md:col-span-6 p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#9e7c2f] font-bold">
                {product.category}
              </span>
              <span className="text-neutral-300">·</span>
              <span className="text-[9px] uppercase tracking-[0.16em] bg-[#090b0e] text-[#e5d29c] px-2 py-0.5 rounded-sm font-bold">
                Diseño Original · No Oficial
              </span>
            </div>

            <h3
              className="text-3xl uppercase font-bold text-[#090b0e] leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {product.name}
            </h3>

            <p
              className="text-2xl font-bold text-[#090b0e]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              ${product.price.toLocaleString('es-CO')}
              <span className="text-[11px] font-sans font-semibold uppercase tracking-widest text-neutral-400 ml-1.5">COP</span>
            </p>

            {product.description && (
              <p className="text-xs text-neutral-600 leading-relaxed">
                {product.description}
              </p>
            )}

            {/* Variantes */}
            {groups.length > 0 && (
              <div className="space-y-3 pt-2">
                {groups.map((group) => (
                  <div key={group.name} className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-neutral-400 font-semibold">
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
                            className={`px-3 py-1 text-[11px] font-semibold uppercase tracking-wide rounded-sm border transition-colors cursor-pointer ${
                              selections[group.name] === opt
                                ? optOut
                                  ? 'border-neutral-400 bg-neutral-200 text-neutral-500 line-through'
                                  : 'border-[#090b0e] bg-[#090b0e] text-white'
                                : optOut
                                  ? 'border-neutral-200 text-neutral-300 line-through'
                                  : 'border-neutral-200 text-neutral-700 hover:border-[#090b0e]'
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
              <p className={`text-[11px] font-semibold ${avail === 0 ? 'text-red-600' : avail <= 3 ? 'text-amber-700' : 'text-emerald-700'}`}>
                {avail === 0
                  ? 'Sin stock en esta combinación'
                  : avail === 1
                    ? '¡Última unidad disponible en esta talla!'
                    : `${avail} unidades disponibles para despacho inmediato`}
              </p>
            )}
          </div>

          <div className="space-y-2.5 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={handleAdd}
              disabled={isDisabled}
              className={`w-full py-3 rounded-md text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer disabled:cursor-not-allowed ${
                isDisabled
                  ? 'bg-neutral-100 text-neutral-400'
                  : 'bg-[#090b0e] hover:bg-[#1a1f27] text-white'
              }`}
            >
              {product.soldOut ? 'Agotado' : isVariantOut ? 'Talla agotada' : '+ Añadir al carrito'}
            </button>
            <Link
              href={`/producto/${product.id}`}
              onClick={onClose}
              className="block text-center text-[11px] uppercase tracking-[0.16em] text-neutral-500 hover:text-[#090b0e] font-semibold py-1 transition-colors"
            >
              Ver ficha completa →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
