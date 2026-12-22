'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCart, buildSelectionsKey } from '@/components/CartProvider';
import Image from 'next/image';
import { useShippingEstimate } from '@/components/useShippingEstimate';


function formatSelections(selections?: Record<string, string>): string {
  if (!selections || Object.keys(selections).length === 0) return '';
  return Object.entries(selections).map(([k, v]) => `${k}: ${v}`).join(', ');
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

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/25 backdrop-blur-sm z-40 transition-opacity"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed top-0 right-0 h-full w-full max-w-sm bg-white z-50 flex flex-col border-l-2 border-[#c8a44d]/50 shadow-2xl transition-transform duration-300 ease-out ${isOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        aria-label="Carrito de compras"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-neutral-200 bg-[#090b0e] text-white">
          <div>
            <h2 className="text-2xl uppercase tracking-wide text-white font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Tu carrito
            </h2>
            {totalItems > 0 && (
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#e5d29c] mt-0.5 font-semibold">
                {totalItems} {totalItems === 1 ? 'ítem' : 'ítems'} · Despacho 24–48 h
              </p>
            )}
          </div>
          <button onClick={closeSidebar} className="text-neutral-400 hover:text-white transition-colors p-1 cursor-pointer" aria-label="Cerrar carrito">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Franja de despacho + barra visual de envío */}
        {items.length > 0 && (
          <div className="px-6 py-3 bg-[#f8f9fa] border-b border-neutral-200 space-y-2">
            <div className="text-[11px] text-neutral-700 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full shrink-0 ${freeShipping ? 'bg-emerald-600' : 'bg-[#c8a44d]'}`} />
                {freeShipping ? (
                  <span>
                    <strong className="text-emerald-700">Tienes envío gratis</strong> en este pedido
                  </span>
                ) : (
                  <span>
                    Envío a toda Colombia en <strong className="text-[#090b0e]">2 a 5 días</strong>
                  </span>
                )}
              </span>
            </div>
            <div className="h-1.5 w-full bg-neutral-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  freeShipping ? 'bg-emerald-600 w-full' : 'bg-[#c8a44d] w-2/3'
                }`}
              />
            </div>
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
              <svg className="w-12 h-12 text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
              </svg>
              <p className="text-xs uppercase tracking-widest text-gray-400">Carrito vacío</p>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-gray-100">
              {items.map(item => {
                const itemKey = `${item.product.id}-${buildSelectionsKey(item.selections)}`;
                const selText = formatSelections(item.selections);
                return (
                  <li key={itemKey} className="py-4 flex gap-4 items-center">
                    {/* Imagen del Producto */}
                    <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-gray-50 border border-gray-100 shrink-0">
                      {item.product.images && item.product.images[0] ? (
                        <Image
                          src={item.product.images[0]}
                          alt={item.product.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gray-100 flex items-center justify-center text-[8px] text-gray-400">
                          Sin foto
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-xs uppercase tracking-widest text-gray-400 mb-0.5">
                        {item.product.category}
                      </p>
                      <p className="text-sm font-medium text-black leading-snug truncate">
                        {item.product.name}
                      </p>
                      {selText && (
                        <p className="text-xs text-gray-400 mt-0.5">{selText}</p>
                      )}
                      <p className="text-sm text-brand-600 font-semibold mt-1" style={{ fontFamily: 'var(--font-dm-serif)' }}>
                        ${(item.product.price * item.quantity).toLocaleString('es-CO')}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div className="flex items-center border border-gray-200">
                        <button
                          onClick={() => updateQty(item.product.id, buildSelectionsKey(item.selections), item.quantity - 1)}
                          className="w-7 h-7 flex items-center justify-center text-gray-500 hover:bg-gray-50 transition-colors text-sm"
                          aria-label="Reducir"
                        >−</button>
                        <span className="w-6 text-center text-xs font-medium text-black">{item.quantity}</span>
                        <button
                          onClick={() => updateQty(item.product.id, buildSelectionsKey(item.selections), item.quantity + 1)}
                          className="w-7 h-7 flex items-center justify-center text-gray-500 hover:bg-gray-50 transition-colors text-sm"
                          aria-label="Aumentar"
                        >+</button>
                      </div>
                      <button
                        onClick={() => removeItem(item.product.id, buildSelectionsKey(item.selections))}
                        className="text-[10px] uppercase tracking-widest text-gray-300 hover:text-red-500 transition-colors"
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
          <div className="px-6 py-5 border-t border-gray-100 flex flex-col gap-3">
            {/* Subtotal */}
            <div className="flex justify-between items-baseline">
              <span className="text-xs uppercase tracking-widest text-gray-400">Subtotal</span>
              <span className="text-sm font-semibold text-black">
                ${totalPrice.toLocaleString('es-CO')}
              </span>
            </div>

            {/* Envío estimado */}
            <div className="flex justify-between items-center">
              <span className="text-xs uppercase tracking-widest text-gray-400">Envío</span>
              {freeShipping ? (
                <span data-testid="sidebar-shipping" className="text-xs font-semibold text-green-600">Gratis</span>
              ) : (
                <span data-testid="sidebar-shipping" className="text-xs font-semibold text-black">${shippingEstimate.toLocaleString('es-CO')}</span>
              )}
            </div>

            {/* Total estimado */}
            <div className="flex justify-between items-baseline pt-2 border-t border-gray-100">
              <span className="text-xs uppercase tracking-widest text-gray-400">Total</span>
              <span data-testid="sidebar-total" className="text-2xl text-brand-600" style={{ fontFamily: 'var(--font-dm-serif)' }}>
                ${(totalPrice + shippingEstimate).toLocaleString('es-CO')}
                <span className="text-xs text-gray-400 font-sans ml-1">est.</span>
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={handleGoToCart}
                className="w-full bg-black hover:bg-neutral-900 text-white py-4 flex items-center justify-center gap-3 transition-colors active:scale-[0.99] text-sm font-medium uppercase tracking-[0.1em]"
              >
                Pagar con Tarjeta / PSE
              </button>
            </div>

            <button
              onClick={clearCart}
              className="text-[10px] uppercase tracking-widest text-gray-300 hover:text-black transition-colors text-center mt-1"
            >
              Vaciar carrito
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
