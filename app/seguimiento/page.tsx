'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Order } from '@/types';
import { formatDateCO } from '@/lib/dates';
import { BRAND } from '@/lib/brand';

const CARRIER_TRACKING_URLS: Record<string, string> = {
  'Interrapidísimo': 'https://siguetuenvio.interrapidisimo.com/',
};

function CarrierTrackingBlock({ order }: { order: Order }) {
  const [copied, setCopied] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  function copyTracking() {
    navigator.clipboard.writeText(order.trackingNumber!);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  const isInterrapidisimo = order.carrier === 'Interrapidísimo';
  const trackingUrl = order.carrier ? CARRIER_TRACKING_URLS[order.carrier] : undefined;

  return (
    <div className="mb-8 rounded-xl overflow-hidden shadow-xs border border-neutral-200">
      {isInterrapidisimo && !logoFailed ? (
        <div className="flex items-center justify-between px-5 py-4 bg-[#12121f]">
          <Image
            src="https://interrapidisimo.com/wp-content/uploads/logo_1_t.png"
            alt="Interrapidísimo"
            height={36}
            width={150}
            style={{ height: '36px', width: 'auto' }}
            onError={() => setLogoFailed(true)}
          />
          <span className="text-xs text-neutral-300">Tu transportadora</span>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[#090b0e]">
          <div className="flex items-center gap-2.5">
            <svg className="w-5 h-5 text-[#c8a44d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l1.04-.346M13 16H9m4 0h5.5M13 6h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16h-1" />
            </svg>
            <span className="text-white font-semibold text-sm">{order.carrier || 'Transportadora'}</span>
          </div>
          <span className="text-xs text-neutral-400">Envío asegurado</span>
        </div>
      )}

      {/* Cuerpo: número de guía */}
      <div className="bg-white px-5 py-5">
        <p className="text-xs text-neutral-500 font-semibold mb-1.5">Número de guía</p>
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <span className="font-mono text-lg sm:text-2xl font-bold text-[#090b0e] tracking-wide break-all">
            {order.trackingNumber}
          </span>
          <button
            type="button"
            onClick={copyTracking}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border cursor-pointer ${
              copied
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:bg-neutral-100'
            }`}
          >
            {copied ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                </svg>
                Copiado
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                Copiar
              </>
            )}
          </button>
        </div>

        {trackingUrl && (
          <a
            href={trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 w-full justify-center bg-[#090b0e] hover:bg-[#181c22] active:scale-[0.99] text-white py-3 rounded-lg text-sm font-bold transition-all"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            Rastrear en {order.carrier}
          </a>
        )}
      </div>
    </div>
  );
}

const STEPS: { label: string; sub: string }[] = [
  { label: 'Pedido recibido', sub: 'Tu pedido fue registrado' },
  { label: 'Pago confirmado', sub: 'El pago fue procesado' },
  { label: 'En preparación', sub: 'Estamos alistando tu pedido' },
  { label: 'En camino', sub: 'Tu pedido está en ruta' },
  { label: 'Entregado', sub: 'Tu pedido llegó' },
];

function stepIndex(status: string): number {
  if (status === 'ENTREGADO') return 5;
  if (status === 'ENVIADO') return 4;
  if (status === 'EN PREPARACIÓN') return 3;
  if (status === 'CONFIRMADO') return 2;
  if (status === 'PAGO PENDIENTE' || status === 'NUEVO PEDIDO') return 1;
  return 0;
}

const STATUS_LABELS: Record<string, { label: string; color: string; bg: string; bar: string; border: string }> = {
  'CONFIRMADO':     { label: 'Pago confirmado',   color: 'text-emerald-800', bg: 'bg-emerald-50', bar: 'bg-emerald-500', border: 'border-emerald-200' },
  'EN PREPARACIÓN': { label: 'En preparación',    color: 'text-amber-800',   bg: 'bg-amber-50',   bar: 'bg-amber-500',   border: 'border-amber-200' },
  'ENVIADO':        { label: 'Enviado',           color: 'text-blue-800',    bg: 'bg-blue-50',    bar: 'bg-blue-500',    border: 'border-blue-200' },
  'ENTREGADO':      { label: 'Entregado',         color: 'text-emerald-800', bg: 'bg-emerald-50', bar: 'bg-emerald-600', border: 'border-emerald-200' },
  'PAGO PENDIENTE': { label: 'Procesando pago',   color: 'text-amber-800',   bg: 'bg-amber-50',   bar: 'bg-amber-400',   border: 'border-amber-200' },
  'NUEVO PEDIDO':   { label: 'Nuevo pedido',      color: 'text-blue-800',    bg: 'bg-blue-50',    bar: 'bg-blue-500',    border: 'border-blue-200' },
  'CANCELADO':      { label: 'Cancelado',         color: 'text-red-800',     bg: 'bg-red-50',     bar: 'bg-red-500',     border: 'border-red-200' },
};

function TrackingView({ order }: { order: Order }) {
  const isCancelled = order.status === 'CANCELADO';
  const active = stepIndex(order.status);
  const progressPct =
    active <= 1 ? 0 : Math.min(100, ((active - 1) / (STEPS.length - 1)) * 100);
  const statusMeta = STATUS_LABELS[order.status] ?? {
    label: order.status,
    color: 'text-neutral-700',
    bg: 'bg-neutral-100',
    bar: 'bg-neutral-400',
    border: 'border-neutral-200',
  };
  const date = formatDateCO(order.createdAt);

  return (
    <div className="max-w-2xl mx-auto py-10 px-4 sm:px-6 animate-fade-in">
      {/* Header */}
      <div className="text-center mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8c6a1b] mb-1">
          Seguimiento de pedido
        </p>
        <h1
          className="text-3xl sm:text-4xl uppercase font-extrabold text-[#090b0e] mb-1 font-mono"
        >
          {order.orderId}
        </h1>
        <p className="text-xs text-neutral-500">{date}</p>
      </div>

      {/* Status badge */}
      <div className={`${statusMeta.bg} border ${statusMeta.border} rounded-xl p-4 mb-8 flex items-center gap-3`}>
        <div className={`w-2.5 h-2.5 rounded-full ${statusMeta.bar} shrink-0`} />
        <span className={`text-sm font-semibold ${statusMeta.color}`}>{statusMeta.label}</span>
      </div>

      {/* Bloque de guía de transporte */}
      {order.trackingNumber && (order.status === 'ENVIADO' || order.status === 'ENTREGADO') && (
        <CarrierTrackingBlock order={order} />
      )}

      {/* Progress steps */}
      {!isCancelled && (
        <div className="bg-white border border-neutral-200 rounded-xl p-6 mb-6 shadow-xs">
          <div className="relative">
            {/* Línea de fondo exacta entre el centro del primer círculo y el último */}
            <div className="absolute left-4 top-4 bottom-4 w-0.5 bg-neutral-200" aria-hidden="true">
              <div
                className="w-full bg-[#090b0e] transition-all duration-700"
                style={{ height: `${progressPct}%` }}
              />
            </div>

            <div className="flex flex-col">
              {STEPS.map((step, i) => {
                const done = i < active;
                const isLatestCompleted = done && i === active - 1 && active < STEPS.length;
                const isNextPending = !done && i === active;
                return (
                  <div key={step.label} className="relative flex items-start gap-4 pb-7 last:pb-0">
                    <div
                      className={`relative z-10 w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-500 ${
                        done
                          ? `bg-[#090b0e] border-[#090b0e] ${isLatestCompleted ? 'ring-4 ring-[#c8a44d]/30' : ''}`
                          : isNextPending
                            ? 'bg-white border-[#c8a44d]'
                            : 'bg-white border-neutral-200'
                      }`}
                    >
                      {done ? (
                        <svg className="w-4 h-4 text-[#e5d29c]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        <div className={`w-2 h-2 rounded-full ${isNextPending ? 'bg-[#c8a44d]' : 'bg-neutral-300'}`} />
                      )}
                    </div>
                    <div className="pt-1">
                      <p className={`text-sm font-semibold ${done || isNextPending ? 'text-[#090b0e]' : 'text-neutral-400'}`}>
                        {step.label}
                      </p>
                      <p className={`text-xs mt-0.5 ${done || isNextPending ? 'text-neutral-600' : 'text-neutral-400'}`}>
                        {step.sub}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Order items */}
      <div className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 mb-6 shadow-xs">
        <h2 className="text-sm font-bold text-[#090b0e] mb-4 pb-3 border-b border-neutral-200">
          Productos
        </h2>
        <ul className="divide-y divide-neutral-200">
          {order.items.map((item, i) => {
            const sel = item.selections
              ? Object.entries(item.selections).map(([k, v]) => `${k}: ${v}`).join(' · ')
              : '';
            return (
              <li key={i} className="py-3 flex justify-between gap-4 first:pt-0 last:pb-0">
                <div>
                  <p className="text-sm font-semibold text-[#090b0e]">
                    {item.quantity} × {item.product.name}
                  </p>
                  {sel && <p className="text-xs text-neutral-500 mt-0.5">{sel}</p>}
                </div>
                <span className="text-sm font-bold text-[#090b0e] self-center whitespace-nowrap tabular-nums">
                  ${(item.product.price * item.quantity).toLocaleString('es-CO')}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 pt-4 border-t border-neutral-200 flex justify-between items-baseline">
          <span className="text-sm font-semibold text-neutral-600">Total</span>
          <span
            className="text-2xl font-extrabold text-[#090b0e] tabular-nums"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ${order.totalPrice.toLocaleString('es-CO')}
          </span>
        </div>
      </div>

      {/* Shipping details */}
      <div className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 mb-8 shadow-xs">
        <h2 className="text-sm font-bold text-[#090b0e] mb-3 pb-3 border-b border-neutral-200">
          Dirección de envío
        </h2>
        <div className="text-sm text-neutral-700 leading-relaxed">
          <p className="font-semibold text-[#090b0e]">{order.shippingDetails.name}</p>
          <p>{order.shippingDetails.address}</p>
          <p>
            {order.shippingDetails.city}
            {order.shippingDetails.department ? `, ${order.shippingDetails.department}` : ''}
          </p>
          <p className="text-neutral-500 text-xs mt-1 tabular-nums">{order.shippingDetails.phone}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Link
          href="/"
          className="flex-1 bg-[#090b0e] hover:bg-[#181c22] text-white text-center py-3.5 text-sm font-bold transition-colors rounded-lg"
        >
          Seguir comprando
        </Link>
        <Link
          href="/seguimiento"
          className="flex-1 border border-neutral-300 bg-white hover:border-[#090b0e] text-[#090b0e] text-center py-3.5 text-sm font-semibold transition-colors rounded-lg"
        >
          Buscar otro pedido
        </Link>
      </div>
    </div>
  );
}

function SearchForm() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const id = value.trim();
    if (id) router.push(`/seguimiento?id=${encodeURIComponent(id)}`);
  }

  return (
    <div className="max-w-md mx-auto py-14 sm:py-20 px-4 text-center animate-fade-in">
      <div className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="w-14 h-14 bg-[#090b0e] text-[#e5d29c] rounded-xl flex items-center justify-center mx-auto mb-5">
          <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
        </div>
        <h1
          className="text-3xl sm:text-4xl uppercase font-extrabold text-[#090b0e] mb-2"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Seguimiento de pedido
        </h1>
        <p className="text-sm text-neutral-600 mb-6 leading-relaxed">
          Ingresa la referencia de tu pedido para ver el estado del envío. La encontrarás en el correo de confirmación.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Ej: VRZ-1234567890-1234"
            aria-label="Referencia del pedido"
            className="w-full border border-neutral-300 rounded-lg px-4 py-3 text-base sm:text-sm text-[#090b0e] placeholder:text-neutral-400 focus:outline-none focus:border-[#090b0e] focus:ring-2 focus:ring-[#090b0e]/10 transition-colors text-center font-mono tracking-wide"
          />
          <button
            type="submit"
            disabled={!value.trim()}
            className="w-full bg-[#090b0e] hover:bg-[#181c22] disabled:opacity-40 text-white py-3.5 text-sm font-bold transition-colors rounded-lg cursor-pointer disabled:cursor-not-allowed"
          >
            Buscar pedido
          </button>
        </form>
      </div>
    </div>
  );
}

function SeguimientoContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('id');

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) return;

    let isSubscribed = true;

    async function fetchOrder() {
      setLoading(true);
      setError('');
      setOrder(null);
      try {
        const r = await fetch(`/api/orders?orderId=${encodeURIComponent(orderId as string)}`);
        if (!r.ok) {
          const errData = await r.json();
          throw new Error(errData.error || 'Pedido no encontrado');
        }
        const data = await r.json();
        if (isSubscribed) {
          setOrder(data);
          setLoading(false);
        }
      } catch (err) {
        if (isSubscribed) {
          setError(err instanceof Error ? err.message : 'Error al cargar los detalles del pedido.');
          setLoading(false);
        }
      }
    }

    fetchOrder();

    return () => {
      isSubscribed = false;
    };
  }, [orderId]);

  if (!orderId) return <SearchForm />;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-10 h-10 border-4 border-[#090b0e] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-neutral-500 font-medium animate-pulse">Buscando pedido...</p>
      </div>
    );
  }

  if (error || !order) {
    const waUrl = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(
      `Hola Verzus Sport, no encuentro el estado de mi pedido ${orderId}. ¿Me ayudan a revisarlo?`
    )}`;
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center animate-fade-in">
        <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-xs">
          <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-5">
            <svg className="w-7 h-7 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2
            className="text-2xl uppercase font-extrabold text-[#090b0e] mb-2"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Pedido no encontrado
          </h2>
          <p className="text-sm text-neutral-600 mb-6">{error || 'No encontramos un pedido con esa referencia.'}</p>
          <div className="flex flex-col gap-2.5">
            <Link
              href="/seguimiento"
              className="inline-block w-full bg-[#090b0e] hover:bg-[#181c22] text-white px-6 py-3 text-sm font-bold transition-colors rounded-lg"
            >
              Intentar de nuevo
            </Link>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block w-full border border-neutral-300 bg-white hover:border-[#090b0e] text-[#090b0e] px-6 py-3 text-sm font-semibold transition-colors rounded-lg"
            >
              Consultar por WhatsApp
            </a>
          </div>
        </div>
      </div>
    );
  }

  return <TrackingView order={order} />;
}

export default function SeguimientoPage() {
  return (
    <main className="flex-1 bg-[#f5f6f8]">
      <Suspense
        fallback={
          <div className="flex justify-center py-24">
            <div className="w-10 h-10 border-4 border-[#090b0e] border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <SeguimientoContent />
      </Suspense>
    </main>
  );
}
