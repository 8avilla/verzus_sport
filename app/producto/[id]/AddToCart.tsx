'use client';

import { useState } from 'react';
import { Product } from '@/types';
import { useCart } from '@/components/CartProvider';
import { usePopup } from '@/components/PopupProvider';
import { trackEvent } from '@/lib/sessionId';
import { getAvailableStock, hasVariantStockMap, LOW_STOCK_THRESHOLD } from '@/lib/variant-stock';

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

  const avail = getAvailableStock(product, selections);
  const isVariantOut = avail !== null && avail <= 0;
  const isDisabled = product.soldOut || isVariantOut;
  const isLowStock = !isDisabled && avail !== null && avail > 0 && avail <= LOW_STOCK_THRESHOLD;
  const usesVariantStock = product.stockTracked && hasVariantStockMap(product);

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

  const groups = product.variantGroups ?? [];

  return (
    <div className="flex flex-col gap-5">
      {groups.map(group => (
        <div key={group.name}>
          <p className="text-xs uppercase tracking-widest text-gray-400 font-semibold mb-2">{group.name}</p>
          <div className="flex flex-wrap gap-2">
            {group.options.map(opt => {
              const optStock = usesVariantStock
                ? getAvailableStock(product, { ...selections, [group.name]: opt })
                : null;
              const optOut = optStock !== null && optStock <= 0;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSelections(prev => ({ ...prev, [group.name]: opt }))}
                  className={`px-4 py-2 text-xs uppercase tracking-wide rounded-full border transition-all duration-150 ${
                    selections[group.name] === opt
                      ? optOut
                        ? 'border-gray-400 bg-gray-200 text-gray-500 line-through'
                        : 'border-black bg-black text-white'
                      : optOut
                        ? 'border-gray-200 text-gray-300 line-through hover:border-gray-400'
                        : 'border-gray-200 text-gray-600 hover:border-black hover:text-black'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Urgencia por últimas unidades (manual) */}
      {!isDisabled && product.lastUnits && !isLowStock && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-orange-50 text-orange-600 border border-orange-200">
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          ¡Últimas unidades disponibles — no te quedes sin el tuyo!
        </div>
      )}

      {/* Urgencia por stock bajo (<= 3) */}
      {isLowStock && avail !== null && (
        <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold ${
          avail <= 2
            ? 'bg-red-50 text-red-700 border border-red-200'
            : 'bg-orange-50 text-orange-600 border border-orange-200'
        }`}>
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          {avail <= 2
            ? `¡${avail === 1 ? 'Queda solo 1 unidad' : `Quedan solo ${avail} unidades`}!`
            : `Solo ${avail} disponibles — ¡últimas unidades!`}
        </div>
      )}

      <button
        onClick={handleAdd}
        disabled={isDisabled}
        className={`w-full py-4 text-sm font-semibold uppercase tracking-widest rounded-xl transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed ${
          isDisabled
            ? 'bg-gray-100 text-gray-400'
            : added
              ? 'bg-black text-white'
              : 'bg-brand-600 hover:bg-brand-700 text-white'
        }`}
      >
        {product.soldOut
          ? 'Producto agotado'
          : isVariantOut
            ? 'Combinación agotada'
            : added
              ? '✓ ¡Añadido al carrito!'
              : '+ Añadir al carrito'}
      </button>

    </div>
  );
}
