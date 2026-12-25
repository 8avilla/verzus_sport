'use client';

import React, { Suspense, useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useCart } from '@/components/CartProvider';
import { Order, Product } from '@/types';
import { formatDateCO } from '@/lib/dates';
import { BRAND, TEAM_BY_SLUG } from '@/lib/brand';

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId') || searchParams.get('bold-order-id');
  const boldTxStatus = searchParams.get('bold-tx-status');
  const { clearCart } = useCart();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(!!orderId);
  const [error, setError] = useState(orderId ? '' : 'ID de pedido no especificado');
  const [upsellProducts, setUpsellProducts] = useState<Product[]>([]);
  const hasFetched = useRef(false);

  useEffect(() => {
    if (!orderId || hasFetched.current) {
      return;
    }
    hasFetched.current = true;

    async function fetchOrder() {
      try {
        const queryParams = new URLSearchParams({ orderId: orderId! });
        if (boldTxStatus) {
          queryParams.append('bold-tx-status', boldTxStatus);
        }

        const response = await fetch(`/api/orders?${queryParams.toString()}`);
        if (!response.ok) {
          throw new Error('No pudimos encontrar el pedido solicitado.');
        }
        const data = (await response.json()) as Order;
        setOrder(data);

        if (
          data.status === 'CONFIRMADO' ||
          data.status === 'PAGO PENDIENTE' ||
          data.status === 'NUEVO PEDIDO' ||
          data.status === 'EN PREPARACIÓN' ||
          data.status === 'ENVIADO' ||
          data.status === 'ENTREGADO'
        ) {
          clearCart();
        }

        // Cargar productos sugeridos
        const purchasedIds = new Set(data.items.map((i: Order['items'][0]) => i.product.id));
        const categories = [...new Set(data.items.map((i: Order['items'][0]) => i.product.category))];
        fetch('/api/productos')
          .then((r) => r.json())
          .then((all: Product[]) => {
            const suggestions = all
              .filter(
                (p) => p.active !== false && !p.soldOut && !purchasedIds.has(p.id) && categories.includes(p.category)
              )
              .slice(0, 3);
            setUpsellProducts(
              suggestions.length >= 2
                ? suggestions
                : all.filter((p) => p.active !== false && !p.soldOut && !purchasedIds.has(p.id)).slice(0, 3)
            );
          })
          .catch(() => {});
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al cargar los detalles del pedido.');
      } finally {
        setLoading(false);
      }
    }

    fetchOrder();
  }, [orderId, boldTxStatus, clearCart]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center py-24 gap-4 bg-[#f5f6f8]">
        <div className="w-10 h-10 border-4 border-[#090b0e] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-neutral-600 font-medium animate-pulse">
          Verificando transacción...
        </p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex-1 flex items-center justify-center py-20 px-5 bg-[#f5f6f8]">
        <div className="max-w-md w-full bg-white border border-neutral-200 p-8 rounded-xl shadow-xs text-center">
          <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-5">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h1
            className="text-2xl uppercase font-extrabold text-[#090b0e] mb-2"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Error en el pedido
          </h1>
          <p className="text-neutral-600 text-sm mb-6">{error || 'El pedido no pudo ser cargado.'}</p>
          <Link
            href="/"
            className="inline-block w-full bg-[#090b0e] hover:bg-[#181c22] text-white py-3.5 rounded-lg text-sm font-bold transition-colors"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  const isPaid =
    order.status === 'CONFIRMADO' ||
    order.status === 'EN PREPARACIÓN' ||
    order.status === 'ENVIADO' ||
    order.status === 'ENTREGADO';
  const isPending = order.status === 'PAGO PENDIENTE';
  const waHelpUrl = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(
    `Hola Verzus Sport, tuve un inconveniente con mi pedido ${order.orderId}. ¿Me pueden ayudar?`
  )}`;

  return (
    <main className="flex-1 bg-[#f5f6f8] py-8 sm:py-12 px-4 sm:px-6 overflow-x-hidden">
      <div className="max-w-4xl mx-auto">
        {/* Status Card */}
        <div className="bg-white border border-neutral-200 p-6 sm:p-8 md:p-10 rounded-xl shadow-xs text-center mb-8 relative overflow-hidden">
          {isPaid && (
            <>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-emerald-500" />
              <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-5">
                <svg className="w-9 h-9" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.25} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h1
                className="text-3xl sm:text-4xl uppercase font-extrabold text-[#090b0e] mb-3"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                ¡Pago confirmado!
              </h1>
              <p className="text-neutral-600 text-sm sm:text-base max-w-lg mx-auto leading-relaxed">
                Tu pago por{' '}
                <strong className="text-[#090b0e] font-bold tabular-nums">
                  ${order.totalPrice.toLocaleString('es-CO')}
                </strong>{' '}
                fue procesado con éxito mediante Bold.co. Ya estamos preparando tu envío.
              </p>
            </>
          )}

          {isPending && (
            <>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-amber-500" />
              <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-5">
                <svg className="w-8 h-8 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h1
                className="text-3xl sm:text-4xl uppercase font-extrabold text-[#090b0e] mb-3"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Pago en procesamiento
              </h1>
              <p className="text-neutral-600 text-sm sm:text-base max-w-lg mx-auto leading-relaxed">
                Tu transacción está pendiente de confirmación en Bold.co. Actualizaremos tu pedido apenas recibamos la respuesta del banco.
              </p>
            </>
          )}

          {!isPaid && !isPending && (
            <>
              <div className="absolute top-0 left-0 w-full h-1.5 bg-red-600" />
              <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-5">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <h1
                className="text-3xl sm:text-4xl uppercase font-extrabold text-[#090b0e] mb-3"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Transacción rechazada
              </h1>
              <p className="text-neutral-600 text-sm sm:text-base max-w-lg mx-auto leading-relaxed">
                No pudimos completar el pago. Verifica los datos o intenta de nuevo con Nequi, PSE u otra tarjeta desde el carrito.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  href="/carrito"
                  className="px-6 py-3 rounded-lg bg-[#090b0e] hover:bg-[#181c22] text-white text-sm font-bold transition-colors"
                >
                  Reintentar en el carrito
                </Link>
                <a
                  href={waHelpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-6 py-3 rounded-lg border border-neutral-300 bg-white hover:border-[#090b0e] text-[#090b0e] text-sm font-semibold transition-colors"
                >
                  Pedir ayuda por WhatsApp
                </a>
              </div>
            </>
          )}

          <div className="mt-8 pt-5 border-t border-neutral-200 flex flex-wrap justify-center gap-6 text-xs text-neutral-500">
            <p>
              Referencia:{' '}
              <span className="font-mono text-[#090b0e] font-semibold">{order.orderId}</span>
            </p>
            <p>
              Fecha:{' '}
              <span className="text-[#090b0e] font-semibold">{formatDateCO(order.createdAt)}</span>
            </p>
          </div>
        </div>

        {/* Details Section */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 items-start">
          {/* Column 1: Items */}
          <div className="md:col-span-3 bg-white border border-neutral-200 p-5 sm:p-6 rounded-xl shadow-xs">
            <h2 className="text-sm font-bold text-[#090b0e] mb-5 pb-3 border-b border-neutral-200">
              Resumen del pedido
            </h2>
            <ul className="divide-y divide-neutral-200">
              {order.items.map((item, idx) => {
                const selections = item.selections
                  ? Object.entries(item.selections).map(([k, v]) => `${k}: ${v}`).join(' · ')
                  : '';
                const team = TEAM_BY_SLUG[item.product.category];
                return (
                  <li key={idx} className="py-4 flex justify-between gap-4 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-xs text-neutral-500 font-medium capitalize mb-0.5">
                        {team?.name ?? item.product.category}
                      </p>
                      <p className="text-sm font-semibold text-[#090b0e]">{item.product.name}</p>
                      {selections && (
                        <p className="text-xs text-neutral-500 mt-0.5">{selections}</p>
                      )}
                      <p className="text-xs text-neutral-500 mt-1 tabular-nums">
                        {item.quantity} × ${item.product.price.toLocaleString('es-CO')}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#090b0e] self-center tabular-nums whitespace-nowrap">
                      ${(item.product.price * item.quantity).toLocaleString('es-CO')}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="mt-5 pt-5 border-t border-neutral-200 flex justify-between items-baseline">
              <span className="text-sm font-semibold text-neutral-600">Total facturado</span>
              <span
                className="text-3xl text-[#090b0e] font-extrabold tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                ${order.totalPrice.toLocaleString('es-CO')}
              </span>
            </div>
          </div>

          {/* Column 2: Shipping Details */}
          <div className="md:col-span-2 bg-white border border-neutral-200 p-5 sm:p-6 rounded-xl shadow-xs flex flex-col gap-5">
            <div>
              <h2 className="text-sm font-bold text-[#090b0e] mb-4 pb-3 border-b border-neutral-200">
                Información de envío
              </h2>
              <div className="flex flex-col gap-3 text-sm">
                <div>
                  <span className="text-xs text-neutral-500 block">Destinatario</span>
                  <span className="text-[#090b0e] font-semibold">{order.shippingDetails.name}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-500 block">Dirección</span>
                  <span className="text-[#090b0e] font-medium">{order.shippingDetails.address}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-500 block">Ciudad</span>
                  <span className="text-[#090b0e] font-medium">
                    {order.shippingDetails.city}
                    {order.shippingDetails.department ? `, ${order.shippingDetails.department}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-neutral-500 block">Celular</span>
                  <span className="text-[#090b0e] font-medium tabular-nums">{order.shippingDetails.phone}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-500 block">Correo de notificación</span>
                  <span className="text-[#090b0e] font-medium break-all">{order.shippingDetails.email}</span>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col gap-2.5">
              <Link
                href={`/seguimiento?id=${encodeURIComponent(order.orderId)}`}
                className="block w-full bg-[#c8a44d] hover:bg-[#d8b55d] text-[#090b0e] text-center py-3.5 rounded-lg text-sm font-bold transition-colors"
              >
                Rastrear mi pedido
              </Link>
              <Link
                href="/"
                className="block w-full bg-[#090b0e] hover:bg-[#181c22] text-white text-center py-3.5 rounded-lg text-sm font-bold transition-colors"
              >
                Seguir comprando
              </Link>
            </div>
          </div>
        </div>

        {/* Upsell */}
        {upsellProducts.length > 0 && (
          <div className="mt-12">
            <div className="flex items-center gap-3 mb-5">
              <div className="h-px flex-1 bg-neutral-200" />
              <h2 className="text-xs uppercase tracking-[0.18em] text-neutral-500 font-bold shrink-0">
                Completa el look
              </h2>
              <div className="h-px flex-1 bg-neutral-200" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {upsellProducts.map((product) => {
                const team = TEAM_BY_SLUG[product.category];
                return (
                  <Link
                    key={product.id}
                    href={`/producto/${product.id}`}
                    className="group bg-white border border-neutral-200 hover:border-neutral-400 rounded-xl overflow-hidden shadow-xs hover:shadow-md transition-all"
                  >
                    <div className="relative aspect-[3/4] bg-neutral-100 overflow-hidden">
                      {product.images?.[0] ? (
                        <Image
                          src={product.images[0]}
                          alt={product.name}
                          fill
                          sizes="(max-width: 768px) 50vw, 33vw"
                          className="object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-neutral-100" />
                      )}
                    </div>
                    <div className="p-3.5">
                      <p className="text-xs text-neutral-500 font-medium capitalize mb-0.5">
                        {team?.name ?? product.category}
                      </p>
                      <p className="text-sm font-semibold text-[#090b0e] leading-snug line-clamp-2">
                        {product.name}
                      </p>
                      <p className="text-sm font-bold text-[#090b0e] mt-1.5 tabular-nums">
                        ${product.price.toLocaleString('es-CO')}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex flex-col items-center justify-center py-24 bg-[#f5f6f8]">
          <div className="w-10 h-10 border-4 border-[#090b0e] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}
