'use client';

import { useEffect, useState } from 'react';
import type { CartItem } from '@/types';

const FALLBACK_PRICE = 20000;

/**
 * Regla única de envío para el panel del carrito y la página /carrito:
 * el envío es gratis solo si TODOS los productos del carrito tienen "envío gratis" (se cobra una vez por pedido).
 * Se consulta el dato actual de los productos porque el carrito guardado en el navegador puede traer datos viejos.
 * `refreshKey` vuelve a consultar (p. ej. al abrir el panel).
 */
export function useShippingEstimate(items: CartItem[], refreshKey?: unknown) {
  const [freeById, setFreeById] = useState<Record<string, boolean> | null>(null);
  const [defaultPrice, setDefaultPrice] = useState<number>(FALLBACK_PRICE);
  const hasItems = items.length > 0;

  useEffect(() => {
    if (!hasItems) return;
    let alive = true;
    fetch('/api/productos')
      .then(r => r.json())
      .then((all: { id: string; freeShipping?: boolean }[]) => {
        if (alive && Array.isArray(all)) setFreeById(Object.fromEntries(all.map(p => [p.id, p.freeShipping === true])));
      })
      .catch(() => {});
    fetch('/api/shipping-rates')
      .then(r => r.json())
      .then((r: { defaultPrice?: number }) => {
        if (alive && typeof r.defaultPrice === 'number') setDefaultPrice(r.defaultPrice);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [hasItems, refreshKey]);

  const free = hasItems && items.every(i => freeById?.[i.product.id] ?? i.product.freeShipping === true);
  return { free, defaultPrice };
}
