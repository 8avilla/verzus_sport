'use client';

import { usePathname } from 'next/navigation';
import { BRAND } from '@/lib/brand';

export default function WhatsAppFloat() {
  const pathname = usePathname();
  // No distraer en el checkout ni en la confirmación
  if (pathname.startsWith('/carrito') || pathname.startsWith('/checkout')) {
    return null;
  }

  const isProductPage = pathname.startsWith('/producto/');
  const waUrl = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(
    'Hola Verzus Sport, necesito ayuda para elegir mi camiseta.'
  )}`;

  return (
    <a
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escribir por WhatsApp a Verzus Sport"
      className={`fixed right-4 sm:right-6 z-30 inline-flex items-center gap-2 rounded-full bg-[#090b0e] hover:bg-[#181c22] text-white border border-[#c8a44d]/50 shadow-xl px-4 py-3 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 ${
        isProductPage ? 'bottom-20 lg:bottom-6' : 'bottom-5 sm:bottom-6'
      }`}
    >
      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">¿Dudas? WhatsApp</span>
      <span className="sm:hidden">WhatsApp</span>
    </a>
  );
}
