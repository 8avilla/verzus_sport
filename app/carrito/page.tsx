'use client';

import React, { useState, useEffect, useRef } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import Image from 'next/image';
import { useCart, buildSelectionsKey } from '@/components/CartProvider';
import { DEPARTMENTS } from '@/lib/colombia';
import { trackEvent, getSessionId } from '@/lib/sessionId';
import { useShippingEstimate } from '@/components/useShippingEstimate';
import { getAvailableStock } from '@/lib/variant-stock';
import { TEAM_BY_SLUG } from '@/lib/brand';

interface BoldCheckoutInstance {
  open: () => void;
}

interface BoldWindow extends Window {
  BoldCheckout?: new (config: {
    apiKey: string | undefined;
    amount: string;
    currency: string;
    orderId: string;
    integritySignature: string;
    redirectionUrl: string;
    originUrl: string;
  }) => BoldCheckoutInstance;
}

function formatSelections(selections?: Record<string, string>): string {
  if (!selections || Object.keys(selections).length === 0) return '';
  return Object.entries(selections).map(([k, v]) => `${k}: ${v}`).join(' · ');
}

const PAYMENT_METHODS = ['Nequi', 'PSE', 'Visa', 'Mastercard', 'Bold'];

const INPUT_CLASS =
  'w-full border border-neutral-300 rounded-lg px-3.5 py-2.5 text-base sm:text-sm text-[#090b0e] placeholder:text-neutral-400 bg-white focus:outline-none focus:border-[#090b0e] focus:ring-2 focus:ring-[#090b0e]/10 transition-colors disabled:bg-neutral-50 disabled:text-neutral-400';

export default function CarritoPage() {
  const { items, removeItem, updateQty, clearCart, totalItems, totalPrice } = useCart();
  const sessionId = useRef<string | null>(null);
  useEffect(() => {
    if (!sessionId.current) {
      sessionId.current = Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
  }, []);

  const [shippingDetails, setShippingDetails] = useState({
    name: '',
    address: '',
    department: '',
    city: '',
    phone: '',
    email: '',
  });

  const [shippingRates, setShippingRates] = useState<{ defaultPrice: number; rates: Record<string, number> } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [loadingStep, setLoadingStep] = useState('');
  const [boldReady, setBoldReady] = useState(false);
  const pendingOrderId = useRef<string | null>(null);
  const pendingOrderTotal = useRef<number | null>(null);

  useEffect(() => {
    fetch('/api/shipping-rates')
      .then((r) => r.json())
      .then(setShippingRates)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if ((window as unknown as BoldWindow).BoldCheckout) {
        setBoldReady(true);
        clearInterval(interval);
      }
    }, 200);
    const timeout = setTimeout(() => clearInterval(interval), 15000);
    return () => { clearInterval(interval); clearTimeout(timeout); };
  }, []);

  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (items.length > 0 && !checkoutTracked.current) {
      checkoutTracked.current = true;
      trackEvent('checkout_start');
    }
  }, [items]);

  // Track cart abandonment: post to /api/abandonos when email is filled and items exist
  useEffect(() => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(shippingDetails.email) || items.length === 0) return;

    const timer = setTimeout(() => {
      fetch('/api/abandonos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: sessionId.current,
          name: shippingDetails.name,
          email: shippingDetails.email,
          phone: shippingDetails.phone,
          city: shippingDetails.city,
          items: items.map((i) => ({ product: { name: i.product.name, price: i.product.price }, quantity: i.quantity })),
          total: totalPrice,
        }),
      }).catch(() => {});
    }, 2000);

    return () => clearTimeout(timer);
  }, [shippingDetails.email, shippingDetails.name, shippingDetails.phone, shippingDetails.city, items, totalPrice]);

  // Si el carrito cambia, invalidar el pedido pendiente cacheado
  const itemsKey = items.map((i) => `${i.product.id}:${i.quantity}`).join(',');
  useEffect(() => {
    pendingOrderId.current = null;
    pendingOrderTotal.current = null;
  }, [itemsKey]);

  const selectedDeptMunicipalities = DEPARTMENTS.find((d) => d.name === shippingDetails.department)?.municipalities ?? [];
  const { free: freeShipping } = useShippingEstimate(items);
  const shippingPrice: number | null = (() => {
    if (freeShipping) return 0;
    if (!shippingDetails.city) return null;
    if (!shippingRates) return null;
    return shippingRates.rates[shippingDetails.city] ?? shippingRates.defaultPrice;
  })();
  const grandTotal = shippingPrice !== null ? totalPrice + shippingPrice : totalPrice;

  const isShippingComplete = Boolean(
    shippingDetails.name.trim() &&
      shippingDetails.email.trim() &&
      shippingDetails.phone.trim() &&
      shippingDetails.address.trim() &&
      shippingDetails.department &&
      shippingDetails.city
  );

  async function handleBoldCheckout(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError('');
    setIsSubmitting(true);
    setLoadingStep('Verificando...');

    try {
      const boldWindow = window as unknown as BoldWindow;
      if (!boldWindow.BoldCheckout) {
        throw new Error('El sistema de pagos está cargando. Espera un momento e intenta de nuevo.');
      }

      let orderId: string;
      const canReuse = pendingOrderId.current && pendingOrderTotal.current === grandTotal;
      if (canReuse) {
        orderId = pendingOrderId.current!;
      } else {
        setLoadingStep('Registrando pedido...');
        const orderResponse = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items,
            totalPrice: grandTotal,
            shippingPrice: shippingPrice ?? 0,
            shippingDetails,
            paymentMethod: 'BOLD',
            status: 'PAGO PENDIENTE',
            salesChannel: 'Tienda Online',
            analyticsSessionId: getSessionId(),
          }),
        });

        const orderData = await orderResponse.json();
        if (!orderResponse.ok) {
          throw new Error(orderData.error || 'Error al registrar el pedido.');
        }

        orderId = orderData.orderId;
        pendingOrderId.current = orderId;
        pendingOrderTotal.current = grandTotal;
      }

      setLoadingStep('Preparando pago seguro...');
      const signatureResponse = await fetch('/api/checkout/bold/signature', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          amount: String(Math.round(grandTotal)),
          currency: 'COP',
        }),
      });

      const signatureData = await signatureResponse.json();
      if (!signatureResponse.ok) {
        throw new Error(signatureData.error || 'Error al validar la firma de la transacción.');
      }

      const { signature } = signatureData;

      setLoadingStep('Abriendo pasarela...');
      const baseOrigin = window.location.origin.includes('localhost')
        ? 'https://sport.verzus.co'
        : window.location.origin.replace('http://', 'https://');

      const apiKey = process.env.NEXT_PUBLIC_BOLD_API_KEY;
      if (!apiKey) {
        throw new Error('La llave pública de Bold (API Key) no se ha cargado. Por favor, asegúrate de haber reiniciado el servidor de desarrollo después de agregarla al archivo .env');
      }

      const checkout = new boldWindow.BoldCheckout({
        apiKey: apiKey,
        amount: String(Math.round(grandTotal)),
        currency: 'COP',
        orderId: orderId,
        integritySignature: signature,
        redirectionUrl: `${baseOrigin}/checkout/success?orderId=${orderId}`,
        originUrl: `${baseOrigin}/carrito`,
      });

      checkout.open();
    } catch (error) {
      console.error('Error al procesar checkout:', error);
      const message = error instanceof Error ? error.message : 'Error inesperado al iniciar el pago digital.';
      setSubmitError(message);
      trackEvent('payment_error', { error: message, ua: navigator.userAgent });
    } finally {
      setIsSubmitting(false);
      setLoadingStep('');
    }
  }

  return (
    <main className="flex-1 bg-[#f5f6f8] py-8 sm:py-12 px-4 sm:px-6 lg:px-8 overflow-x-hidden">
      <div className="max-w-6xl mx-auto">
        {/* Cabecera + stepper de checkout */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-6 border-b border-neutral-200">
          <div>
            <Link
              href="/#catalogo"
              className="text-xs font-semibold text-neutral-500 hover:text-[#090b0e] transition-colors"
            >
              ← Seguir comprando
            </Link>
            <h1
              className="text-4xl sm:text-5xl uppercase font-extrabold text-[#090b0e] leading-none mt-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tu carrito
            </h1>
          </div>

          {items.length > 0 && (
            <ol className="flex items-center gap-2 sm:gap-3 text-xs font-semibold" aria-label="Pasos del pedido">
              <li className="flex items-center gap-1.5 text-[#090b0e]">
                <span className="w-5 h-5 rounded-full bg-[#090b0e] text-[#e5d29c] flex items-center justify-center text-[11px] font-bold">
                  1
                </span>
                <span>Carrito</span>
              </li>
              <span className="w-4 h-px bg-neutral-300" aria-hidden="true" />
              <li className={`flex items-center gap-1.5 ${isShippingComplete ? 'text-[#090b0e]' : 'text-neutral-700'}`}>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    isShippingComplete ? 'bg-[#090b0e] text-[#e5d29c]' : 'bg-[#c8a44d] text-[#090b0e]'
                  }`}
                >
                  2
                </span>
                <span>Envío</span>
              </li>
              <span className="w-4 h-px bg-neutral-300" aria-hidden="true" />
              <li className={`flex items-center gap-1.5 ${isShippingComplete ? 'text-[#090b0e]' : 'text-neutral-400'}`}>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    isShippingComplete ? 'bg-[#c8a44d] text-[#090b0e]' : 'bg-neutral-200 text-neutral-500'
                  }`}
                >
                  3
                </span>
                <span>Pago seguro</span>
              </li>
            </ol>
          )}
        </div>

        {items.length === 0 ? (
          <div className="bg-white border border-neutral-200 rounded-xl p-10 sm:p-12 text-center shadow-xs max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-neutral-100 text-neutral-400 flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
            </div>
            <h2
              className="text-2xl uppercase font-extrabold text-[#090b0e] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Tu carrito está vacío
            </h2>
            <p className="text-neutral-600 mb-6 text-sm">
              Aún no has agregado camisetas a tu pedido.
            </p>
            <Link
              href="/#catalogo"
              className="inline-block bg-[#090b0e] hover:bg-[#181c22] text-white px-7 py-3.5 rounded-lg text-sm font-bold transition-colors"
            >
              Explorar colección
            </Link>
          </div>
        ) : (
          <>
            {/* Atajo móvil para saltar directo a los datos de envío */}
            <div className="lg:hidden mb-5 bg-[#090b0e] text-white rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-neutral-300 tabular-nums">
                  {totalItems} {totalItems === 1 ? 'camiseta' : 'camisetas'} · Total actual
                </p>
                <p
                  className="text-xl font-extrabold text-[#e5d29c] leading-tight tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  ${grandTotal.toLocaleString('es-CO')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => document.getElementById('datos-envio')?.scrollIntoView({ behavior: 'smooth' })}
                className="px-4 py-2 rounded-lg bg-[#c8a44d] hover:bg-[#d8b55d] text-[#090b0e] text-xs font-bold shrink-0 cursor-pointer transition-colors"
              >
                Ir a envío ↓
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* Columna Izquierda: Listado de Ítems */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-6 shadow-xs">
                  <div className="flex justify-between items-center mb-4 pb-3 border-b border-neutral-200">
                    <h2 className="text-sm font-bold text-[#090b0e]">
                      Artículos ({totalItems})
                    </h2>
                    <button
                      type="button"
                      onClick={clearCart}
                      className="text-xs font-medium text-neutral-500 hover:text-red-600 transition-colors cursor-pointer"
                    >
                      Vaciar
                    </button>
                  </div>

                  <ul className="divide-y divide-neutral-200">
                    {items.map((item) => {
                      const selKey = buildSelectionsKey(item.selections);
                      const itemKey = `${item.product.id}-${selKey}`;
                      const selectionsText = formatSelections(item.selections);
                      const maxStock = getAvailableStock(item.product, item.selections);
                      const atMaxStock = maxStock !== null && item.quantity >= maxStock;
                      const team = TEAM_BY_SLUG[item.product.category];

                      return (
                        <li key={itemKey} className="py-5 flex gap-4 items-start first:pt-0 last:pb-0">
                          {/* Imagen 3:4 alineada arriba */}
                          <Link
                            href={`/producto/${item.product.id}`}
                            className="relative w-16 h-[84px] rounded-lg overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0"
                          >
                            {item.product.images && item.product.images[0] ? (
                              <Image
                                src={item.product.images[0]}
                                alt={item.product.name}
                                fill
                                sizes="64px"
                                className="object-cover object-top"
                              />
                            ) : (
                              <div className="w-full h-full bg-neutral-100 flex items-center justify-center text-[10px] text-neutral-400">
                                Sin foto
                              </div>
                            )}
                          </Link>

                          {/* Detalles de Producto */}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-neutral-500 font-medium capitalize mb-0.5 truncate">
                              {team?.name ?? item.product.category}
                            </p>
                            <Link
                              href={`/producto/${item.product.id}`}
                              className="text-sm sm:text-base font-semibold text-[#090b0e] hover:underline leading-snug line-clamp-2"
                            >
                              {item.product.name}
                            </Link>
                            {selectionsText && (
                              <p className="text-xs text-neutral-500 mt-1">{selectionsText}</p>
                            )}
                            <p className="text-sm sm:text-base font-bold text-[#090b0e] mt-2 tabular-nums">
                              ${(item.product.price * item.quantity).toLocaleString('es-CO')}
                              {item.quantity > 1 && (
                                <span className="text-xs font-normal text-neutral-500 ml-1.5">
                                  (${item.product.price.toLocaleString('es-CO')} c/u)
                                </span>
                              )}
                            </p>
                            {atMaxStock && (
                              <p className="text-xs text-amber-700 font-medium mt-0.5">
                                Máximo disponible: {maxStock}
                              </p>
                            )}
                          </div>

                          {/* Modificar Cantidad & Eliminar */}
                          <div className="flex flex-col items-end gap-2.5 shrink-0">
                            <div className="flex items-center border border-neutral-300 rounded-md overflow-hidden">
                              <button
                                type="button"
                                onClick={() => updateQty(item.product.id, selKey, item.quantity - 1)}
                                className="w-8 h-8 flex items-center justify-center text-neutral-700 hover:bg-neutral-100 transition-colors text-sm font-semibold cursor-pointer"
                                aria-label="Reducir cantidad"
                              >
                                −
                              </button>
                              <span className="w-8 text-center text-xs font-semibold text-[#090b0e] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={atMaxStock}
                                onClick={() => updateQty(item.product.id, selKey, item.quantity + 1)}
                                className="w-8 h-8 flex items-center justify-center text-neutral-700 hover:bg-neutral-100 disabled:text-neutral-300 disabled:hover:bg-transparent transition-colors text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
                                aria-label="Aumentar cantidad"
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(item.product.id, selKey)}
                              className="text-xs font-medium text-neutral-500 hover:text-red-600 transition-colors cursor-pointer"
                            >
                              Eliminar
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              {/* Columna Derecha: Formulario & Totales */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                {/* Formulario de Envío */}
                <div id="datos-envio" className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 shadow-xs scroll-mt-24">
                  <h2 className="text-sm font-bold text-[#090b0e] mb-5 pb-3 border-b border-neutral-200">
                    Datos de envío
                  </h2>

                  <form id="checkout-form" onSubmit={handleBoldCheckout} className="flex flex-col gap-4">
                    {submitError && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-sm text-red-700">
                        {submitError}
                      </div>
                    )}

                    <div>
                      <label htmlFor="ship-name" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                        Nombre completo
                      </label>
                      <input
                        id="ship-name"
                        type="text"
                        required
                        autoComplete="name"
                        disabled={isSubmitting}
                        value={shippingDetails.name}
                        onChange={(e) => setShippingDetails({ ...shippingDetails, name: e.target.value })}
                        className={INPUT_CLASS}
                        placeholder="Ej: Juan Pérez"
                      />
                    </div>

                    <div>
                      <label htmlFor="ship-email" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                        Correo electrónico
                      </label>
                      <input
                        id="ship-email"
                        type="email"
                        required
                        autoComplete="email"
                        disabled={isSubmitting}
                        value={shippingDetails.email}
                        onChange={(e) => setShippingDetails({ ...shippingDetails, email: e.target.value })}
                        className={INPUT_CLASS}
                        placeholder="ejemplo@correo.com"
                      />
                    </div>

                    <div>
                      <label htmlFor="ship-phone" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                        Número celular (WhatsApp)
                      </label>
                      <input
                        id="ship-phone"
                        type="tel"
                        inputMode="tel"
                        required
                        autoComplete="tel"
                        disabled={isSubmitting}
                        value={shippingDetails.phone}
                        onChange={(e) => setShippingDetails({ ...shippingDetails, phone: e.target.value })}
                        className={INPUT_CLASS}
                        placeholder="Ej: 3128977257"
                      />
                    </div>

                    <div>
                      <label htmlFor="ship-address" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                        Dirección de envío
                      </label>
                      <input
                        id="ship-address"
                        type="text"
                        required
                        autoComplete="street-address"
                        disabled={isSubmitting}
                        value={shippingDetails.address}
                        onChange={(e) => setShippingDetails({ ...shippingDetails, address: e.target.value })}
                        className={INPUT_CLASS}
                        placeholder="Ej: Calle 10 # 5-12, Apto 402"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="ship-dept" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                          Departamento
                        </label>
                        <select
                          id="ship-dept"
                          required
                          disabled={isSubmitting}
                          value={shippingDetails.department}
                          onChange={(e) => setShippingDetails({ ...shippingDetails, department: e.target.value, city: '' })}
                          className={INPUT_CLASS}
                        >
                          <option value="">Selecciona un departamento</option>
                          {DEPARTMENTS.map((d) => (
                            <option key={d.name} value={d.name}>{d.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="ship-city" className="block text-xs font-semibold text-neutral-700 mb-1.5">
                          Ciudad / Municipio
                        </label>
                        <select
                          id="ship-city"
                          required
                          disabled={isSubmitting || !shippingDetails.department}
                          value={shippingDetails.city}
                          onChange={(e) => setShippingDetails({ ...shippingDetails, city: e.target.value })}
                          className={INPUT_CLASS}
                        >
                          <option value="">Selecciona una ciudad</option>
                          {selectedDeptMunicipalities.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </form>
                </div>

                {/* Caja de Total & CTAs */}
                <div className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 shadow-xs flex flex-col gap-5">
                  <div>
                    <h2 className="text-sm font-bold text-[#090b0e] mb-4 pb-3 border-b border-neutral-200">
                      Resumen de compra
                    </h2>
                    <div className="space-y-2.5 text-sm">
                      <div className="flex justify-between items-baseline text-neutral-600">
                        <span>Cantidad de ítems:</span>
                        <span className="font-medium text-[#090b0e] tabular-nums">
                          {totalItems} {totalItems === 1 ? 'unidad' : 'unidades'}
                        </span>
                      </div>
                      <div className="flex justify-between items-baseline text-neutral-600">
                        <span>Subtotal:</span>
                        <span className="font-medium text-[#090b0e] tabular-nums">
                          ${totalPrice.toLocaleString('es-CO')}
                        </span>
                      </div>
                      <div className="flex justify-between items-baseline text-neutral-600">
                        <span className="shrink-0">Envío:</span>
                        {shippingPrice === null ? (
                          <span className="text-neutral-500 italic text-right ml-2">
                            {shippingDetails.city && !shippingRates ? 'Calculando...' : 'Selecciona ciudad'}
                          </span>
                        ) : freeShipping ? (
                          <span data-testid="shipping-free" className="font-semibold text-emerald-700">
                            Gratis
                          </span>
                        ) : (
                          <span data-testid="shipping-price" className="font-medium text-[#090b0e] tabular-nums">
                            ${shippingPrice.toLocaleString('es-CO')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-between items-baseline pt-4 mt-4 border-t border-neutral-200">
                      <span className="text-sm font-bold text-[#090b0e]">Total a Pagar</span>
                      <span
                        data-testid="cart-total"
                        className="text-3xl font-extrabold text-[#090b0e] tabular-nums"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        ${grandTotal.toLocaleString('es-CO')}
                      </span>
                    </div>
                  </div>

                  {/* Sellos de confianza */}
                  <div className="grid grid-cols-3 gap-2 py-3 border-y border-neutral-200">
                    <div className="flex flex-col items-center gap-1 text-center">
                      <svg className="w-5 h-5 text-[#c8a44d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                      <span className="text-[11px] font-medium text-neutral-600 leading-tight">Pago seguro<br />Bold</span>
                    </div>
                    <div className="flex flex-col items-center gap-1 text-center">
                      <svg className="w-5 h-5 text-[#c8a44d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      <span className="text-[11px] font-medium text-neutral-600 leading-tight">Envío a toda<br />Colombia</span>
                    </div>
                    <div className="flex flex-col items-center gap-1 text-center">
                      <svg className="w-5 h-5 text-[#c8a44d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" />
                      </svg>
                      <span className="text-[11px] font-medium text-neutral-600 leading-tight">Cambios<br />en 5 días</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    {submitError && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-sm text-red-700">
                        {submitError}
                      </div>
                    )}
                    <button
                      type="submit"
                      form="checkout-form"
                      disabled={isSubmitting || !boldReady}
                      className="w-full bg-[#090b0e] hover:bg-[#181c22] disabled:opacity-60 disabled:cursor-not-allowed text-white py-4 rounded-lg flex items-center justify-center gap-2.5 transition-all active:scale-[0.99] text-sm font-bold cursor-pointer shadow-sm"
                    >
                      {isSubmitting ? (
                        <>
                          <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin shrink-0" />
                          <span>{loadingStep}</span>
                        </>
                      ) : !boldReady ? (
                        <>
                          <span className="inline-block w-4 h-4 border-2 border-white/60 border-t-transparent rounded-full animate-spin shrink-0" />
                          <span>Cargando pasarela...</span>
                        </>
                      ) : (
                        'Pagar con Nequi, PSE o Tarjeta'
                      )}
                    </button>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {PAYMENT_METHODS.map((method) => (
                        <span
                          key={method}
                          className="px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200 text-[11px] font-medium text-neutral-600"
                        >
                          {method}
                        </span>
                      ))}
                    </div>

                    {!isSubmitting && boldReady && (
                      <p className="text-center text-xs text-neutral-500 leading-snug">
                        Pasarela certificada Bold — transacción protegida sin salir de la tienda
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      <Script
        src="https://checkout.bold.co/library/boldPaymentButton.js"
        strategy="afterInteractive"
        onReady={() => {
          if ((window as unknown as BoldWindow).BoldCheckout) {
            setBoldReady(true);
          }
        }}
      />
    </main>
  );
}
