'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Product } from '@/types';
import { BRAND } from '@/lib/brand';
import { useCart } from '@/components/CartProvider';
import { usePopup } from '@/components/PopupProvider';
import { trackEvent } from '@/lib/sessionId';
import { getAvailableStock, hasVariantStockMap, LOW_STOCK_THRESHOLD } from '@/lib/variant-stock';
import type { FitTab } from '@/components/SizeGuide';
import StickyAddToCart from './StickyAddToCart';

const SizeGuideModal = dynamic(() => import('@/components/SizeGuideModal'), { ssr: false });

export default function AddToCart({ product }: { product: Product }) {
  const { addItem, openSidebar } = useCart();
  const { openPopup } = usePopup();
  const [selections, setSelections] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const g of product.variantGroups ?? []) {
      if (g.options.length > 0) init[g.name] = g.options[0];
    }
    return init;
  });
  const [added, setAdded] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const avail = getAvailableStock(product, selections);
  const isVariantOut = avail !== null && avail <= 0;
  const isDisabled = product.soldOut || isVariantOut;
  const isLowStock = !isDisabled && avail !== null && avail > 0 && avail <= LOW_STOCK_THRESHOLD;
  const usesVariantStock = product.stockTracked && hasVariantStockMap(product);

  const groups = product.variantGroups ?? [];
  const sizeGroup = groups.find((g) => g.name.toLowerCase().includes('talla'));
  const cutGroup = groups.find((g) => g.name.toLowerCase().includes('corte'));
  const initialFit: FitTab =
    cutGroup && selections[cutGroup.name]?.toLowerCase().includes('mujer')
      ? 'mujer'
      : product.name.toLowerCase().includes('mujer')
        ? 'mujer'
        : 'hombre';

  const selectionSummary = Object.values(selections).filter(Boolean).join(' · ');
  const waHref = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(
    `Hola Verzus Sport, tengo una consulta sobre "${product.name}"${selectionSummary ? ` (${selectionSummary})` : ''}.`
  )}`;

  function handleAdd() {
    if (isDisabled) return;
    const doAdd = () => {
      addItem(product, Object.keys(selections).length > 0 ? selections : undefined);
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

  return (
    <>
      <div className="flex flex-col gap-5">
        {groups.map((group) => {
          const isSizeGroup = group.name.toLowerCase().includes('talla');
          return (
            <div key={group.name}>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <p className="text-xs font-semibold text-neutral-700">
                  {group.name}
                  {selections[group.name] && (
                    <span className="text-neutral-500 font-normal ml-1.5">
                      · {selections[group.name]}
                    </span>
                  )}
                </p>
                {isSizeGroup && (
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8c6a1b] hover:text-[#090b0e] underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7h18M3 17h18M6 7v4m4-4v3m4-3v4m4-4v3" />
                    </svg>
                    ¿Cuál es mi talla?
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {group.options.map((opt) => {
                  const optStock = usesVariantStock
                    ? getAvailableStock(product, { ...selections, [group.name]: opt })
                    : null;
                  const optOut = optStock !== null && optStock <= 0;
                  const isSelected = selections[group.name] === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSelections((prev) => ({ ...prev, [group.name]: opt }))}
                      className={`min-w-[44px] px-4 py-2 text-sm font-semibold rounded-md border transition-colors duration-150 cursor-pointer ${
                        isSelected
                          ? optOut
                            ? 'border-neutral-300 bg-neutral-200 text-neutral-500 line-through'
                            : 'border-[#090b0e] bg-[#090b0e] text-white shadow-xs'
                          : optOut
                            ? 'border-neutral-200 text-neutral-400 line-through hover:border-neutral-300'
                            : 'border-neutral-300 bg-white text-neutral-700 hover:border-[#090b0e] hover:text-[#090b0e]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Acceso a guía de tallas incluso si el producto no define un grupo llamado "Talla" */}
        {!sizeGroup && (
          <div>
            <button
              type="button"
              onClick={() => setSizeGuideOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8c6a1b] hover:text-[#090b0e] underline underline-offset-4 transition-colors cursor-pointer"
            >
              Ver guía de tallas
            </button>
          </div>
        )}

        {/* Indicador de disponibilidad */}
        {!isDisabled && !isLowStock && !product.lastUnits && (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            <span>Disponible para despacho inmediato (24–48 h)</span>
          </div>
        )}

        {/* Urgencia por últimas unidades (manual) */}
        {!isDisabled && product.lastUnits && !isLowStock && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            Últimas unidades disponibles en esta referencia
          </div>
        )}

        {/* Urgencia por stock bajo (<= 3) */}
        {isLowStock && avail !== null && (
          <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold ${
            avail <= 2
              ? 'bg-red-50 text-red-700 border border-red-200'
              : 'bg-amber-50 text-amber-800 border border-amber-200'
          }`}>
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            {avail <= 2
              ? `${avail === 1 ? 'Queda solo 1 unidad' : `Quedan solo ${avail} unidades`} en esta selección`
              : `Solo ${avail} disponibles en esta selección`}
          </div>
        )}

        {/* Botones de acción */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleAdd}
            disabled={isDisabled}
            className={`w-full py-4 text-sm font-bold rounded-lg transition-all duration-150 active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed ${
              isDisabled
                ? 'bg-neutral-100 text-neutral-400'
                : added
                  ? 'bg-[#c8a44d] text-[#090b0e] btn-cart-added'
                  : 'bg-[#090b0e] hover:bg-[#181c22] text-white shadow-sm'
            }`}
          >
            {product.soldOut
              ? 'Producto agotado'
              : isVariantOut
                ? 'Combinación agotada'
                : added
                  ? '✓ Añadido al carrito'
                  : 'Añadir al carrito'}
          </button>

          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 px-4 rounded-lg border border-neutral-300 bg-white hover:border-[#090b0e] text-[#090b0e] text-sm font-semibold transition-colors flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            ¿Dudas con esta camiseta? Escríbenos
          </a>
        </div>
      </div>

      {/* Barra móvil sticky sincronizada con la selección actual */}
      <StickyAddToCart
        productName={product.name}
        price={product.price}
        soldOut={product.soldOut ?? false}
        isVariantOut={isVariantOut}
        added={added}
        selectionSummary={selectionSummary}
        onAdd={handleAdd}
      />

      {sizeGuideOpen && (
        <SizeGuideModal
          initialFit={initialFit}
          availableSizes={sizeGroup?.options}
          productName={product.name}
          onSelectSize={
            sizeGroup
              ? (size) => setSelections((prev) => ({ ...prev, [sizeGroup.name]: size }))
              : undefined
          }
          onClose={() => setSizeGuideOpen(false)}
        />
      )}
    </>
  );
}
