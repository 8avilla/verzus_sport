'use client';

import { useEffect, useState } from 'react';

interface StickyAddToCartProps {
  productName: string;
  price: number;
  soldOut: boolean;
  isVariantOut?: boolean;
  added?: boolean;
  selectionSummary?: string;
  onAdd?: () => void;
}

export default function StickyAddToCart({
  productName,
  price,
  soldOut,
  isVariantOut = false,
  added = false,
  selectionSummary,
  onAdd,
}: StickyAddToCartProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = document.getElementById('add-to-cart-section');
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting),
      { threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  function handleClick() {
    if (soldOut) return;
    if (isVariantOut || !onAdd) {
      document.getElementById('add-to-cart-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      return;
    }
    onAdd();
  }

  return (
    <div
      className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-neutral-200 px-4 py-3 shadow-[0_-6px_24px_rgba(9,11,14,0.10)] transition-transform duration-300 ${
        visible ? 'translate-y-0' : 'translate-y-full'
      }`}
    >
      <div className="flex items-center gap-3 max-w-lg mx-auto">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-[#090b0e] truncate">
            {selectionSummary ? `${productName} · ${selectionSummary}` : productName}
          </p>
          <p className="text-base font-extrabold text-[#090b0e] leading-tight tabular-nums">
            ${price.toLocaleString('es-CO')}
            <span className="text-[11px] font-medium text-neutral-500 ml-1">COP</span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleClick}
          disabled={soldOut}
          className={`shrink-0 px-5 py-3 text-sm font-bold rounded-lg transition-colors active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed ${
            soldOut
              ? 'bg-neutral-100 text-neutral-400'
              : isVariantOut
                ? 'bg-neutral-900 text-white'
                : added
                  ? 'bg-[#c8a44d] text-[#090b0e]'
                  : 'bg-[#090b0e] hover:bg-[#181c22] text-white'
          }`}
        >
          {soldOut
            ? 'Agotado'
            : isVariantOut
              ? 'Elegir otra talla'
              : added
                ? 'Añadido'
                : 'Añadir al carrito'}
        </button>
      </div>
    </div>
  );
}
