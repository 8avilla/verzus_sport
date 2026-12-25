'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useCart, buildSelectionsKey } from '@/components/CartProvider';
import { useShippingEstimate } from '@/components/useShippingEstimate';
import { getAvailableStock } from '@/lib/variant-stock';
import { TEAM_BY_SLUG } from '@/lib/brand';

function formatSelections(selections?: Record<string, string>): string {
  if (!selections || Object.keys(selections).length === 0) return '';
  return Object.entries(selections).map(([k, v]) => `${k}: ${v}`).join(' · ');
}

export default function CartSidebar() {
  const { items, isOpen, closeSidebar, removeItem, updateQty, clearCart, totalItems, totalPrice } =
    useCart();
  const router = useRouter();
  const { free: freeShipping, defaultPrice } = useShippingEstimate(items, isOpen);
  const shippingEstimate = freeShipping ? 0 : defaultPrice;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeSidebar();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeSidebar]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  function handleGoToCart() {
    closeSidebar();
    router.push('/carrito');
  }

  function handleExplore() {
    closeSidebar();
    router.push('/#catalogo');
  }

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 transition-opacity"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed top-0 right-0 h-full w-full max-w-sm bg-white z-50 flex flex-col border-l border-neutral-200 shadow-2xl transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        aria-label="Carrito de compras"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#090b0e] text-white">
          <div>
            <h2
              className="text-2xl uppercase tracking-wide text-white font-extrabold leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tu carrito
            </h2>
            {totalItems > 0 && (
              <p className="text-xs text-[#e5d29c] mt-1 font-medium tabular-nums">
                {totalItems} {totalItems === 1 ? 'ítem' : 'ítems'} · Despacho 24–48 h
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={closeSidebar}
            className="w-9 h-9 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors flex items-center justify-center cursor-pointer"
            aria-label="Cerrar carrito"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Franja informativa honesta de envío (sin barra de progreso falsa) */}
        {items.length > 0 && (
          <div
            className={`px-5 py-3 border-b text-xs flex items-center gap-2.5 ${
              freeShipping
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-[#f8f9fa] border-neutral-200 text-neutral-700'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                freeShipping ? 'bg-emerald-600' : 'bg-[#c8a44d]'
              }`}
              aria-hidden="true"
            />
            {freeShipping ? (
              <span>
                <strong className="font-semibold">¡Tienes envío gratis</strong> en este pedido!
              </span>
            ) : (
              <span>
                Envío asegurado a toda Colombia en <strong className="text-[#090b0e]">2 a 5 días hábiles</strong>
              </span>
            )}
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-4">
              <div className="w-14 h-14 rounded-2xl bg-neutral-100 flex items-center justify-center text-neutral-400">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#090b0e]">Tu carrito está vacío</p>
                <p className="text-xs text-neutral-500">Elige tu camiseta y talla favorita para empezar.</p>
              </div>
              <button
                type="button"
                onClick={handleExplore}
                className="mt-1 px-5 py-2.5 rounded-lg bg-[#090b0e] hover:bg-[#181c22] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                Explorar colección
              </button>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-neutral-200">
              {items.map((item) => {
                const selKey = buildSelectionsKey(item.selections);
                const itemKey = `${item.product.id}-${selKey}`;
                const selText = formatSelections(item.selections);
                const maxStock = getAvailableStock(item.product, item.selections);
                const atMaxStock = maxStock !== null && item.quantity >= maxStock;
                const team = TEAM_BY_SLUG[item.product.category];

                return (
                  <li key={itemKey} className="py-4 first:pt-0 last:pb-0 flex gap-3.5 items-start">
                    {/* Imagen 3:4 alineada arriba */}
                    <div className="relative w-14 h-[74px] rounded-lg overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0">
                      {item.product.images && item.product.images[0] ? (
                        <Image
                          src={item.product.images[0]}
                          alt={item.product.name}
                          fill
                          sizes="56px"
                          className="object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full bg-neutral-100 flex items-center justify-center text-[10px] text-neutral-400">
                          Sin foto
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-neutral-500 capitalize truncate">
                        {team?.name ?? item.product.category}
                      </p>
                      <p className="text-sm font-semibold text-[#090b0e] leading-snug line-clamp-2">
                        {item.product.name}
                      </p>
                      {selText && (
                        <p className="text-xs text-neutral-500 mt-0.5">{selText}</p>
                      )}
                      <p className="text-sm text-[#090b0e] font-bold mt-1.5 tabular-nums">
                        ${(item.product.price * item.quantity).toLocaleString('es-CO')}
                      </p>
                      {atMaxStock && (
                        <p className="text-[11px] text-amber-700 font-medium mt-0.5">
                          Máx. disponible ({maxStock})
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div className="flex items-center border border-neutral-300 rounded-md overflow-hidden">
                        <button
                          type="button"
                          onClick={() => updateQty(item.product.id, selKey, item.quantity - 1)}
                          className="w-7 h-7 flex items-center justify-center text-neutral-700 hover:bg-neutral-100 transition-colors text-sm font-medium cursor-pointer"
                          aria-label="Reducir"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-xs font-semibold text-[#090b0e] tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={atMaxStock}
                          onClick={() => updateQty(item.product.id, selKey, item.quantity + 1)}
                          className="w-7 h-7 flex items-center justify-center text-neutral-700 hover:bg-neutral-100 disabled:text-neutral-300 disabled:hover:bg-transparent transition-colors text-sm font-medium cursor-pointer disabled:cursor-not-allowed"
                          aria-label="Aumentar"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.product.id, selKey)}
                        className="text-xs font-medium text-neutral-500 hover:text-red-600 transition-colors cursor-pointer"
                        aria-label="Eliminar"
                      >
                        Eliminar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-5 py-4 border-t border-neutral-200 bg-[#f8f9fa] flex flex-col gap-2.5">
            <div className="flex justify-between items-baseline text-sm">
              <span className="text-neutral-600">Subtotal</span>
              <span className="font-semibold text-[#090b0e] tabular-nums">
                ${totalPrice.toLocaleString('es-CO')}
              </span>
            </div>

            <div className="flex justify-between items-center text-sm">
              <span className="text-neutral-600">Envío estimado</span>
              {freeShipping ? (
                <span data-testid="sidebar-shipping" className="font-semibold text-emerald-700">
                  Gratis
                </span>
              ) : (
                <span data-testid="sidebar-shipping" className="font-semibold text-[#090b0e] tabular-nums">
                  ${shippingEstimate.toLocaleString('es-CO')}
                </span>
              )}
            </div>

            <div className="flex justify-between items-baseline pt-2.5 border-t border-neutral-200">
              <span className="text-sm font-semibold text-[#090b0e]">Total</span>
              <span
                data-testid="sidebar-total"
                className="text-2xl font-extrabold text-[#090b0e] tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                ${(totalPrice + shippingEstimate).toLocaleString('es-CO')}
                <span className="text-xs text-neutral-500 font-sans font-medium ml-1">est.</span>
              </span>
            </div>

            <div className="pt-1 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleGoToCart}
                className="w-full bg-[#090b0e] hover:bg-[#181c22] text-white py-3.5 rounded-lg flex items-center justify-center gap-2 transition-colors active:scale-[0.99] text-sm font-bold cursor-pointer shadow-sm"
              >
                <span>Finalizar compra</span>
                <span aria-hidden="true">→</span>
              </button>
              <p className="text-center text-xs text-neutral-500">
                Paga con Nequi, PSE o tarjeta por Bold
              </p>
            </div>

            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-medium text-neutral-500 hover:text-red-600 transition-colors text-center pt-1 cursor-pointer"
            >
              Vaciar carrito
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
