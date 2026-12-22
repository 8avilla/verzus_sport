import type { Product, VariantGroup } from '@/types';

function cleanPart(s: string): string {
  return s.trim().replace(/[.$|:]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Clave canónica para una combinación de selecciones, p. ej. "Corte:Mujer|Talla:M". */
export function buildVariantKey(selections?: Record<string, string>): string {
  if (!selections) return '';
  const entries = Object.entries(selections)
    .filter(([k, v]) => k.trim() !== '' && v.trim() !== '')
    .sort(([a], [b]) => a.localeCompare(b, 'es'));
  if (entries.length === 0) return '';
  return entries.map(([k, v]) => `${cleanPart(k)}:${cleanPart(v)}`).join('|');
}

/** Genera todas las claves posibles a partir de `variantGroups` (producto cartesiano). */
export function listVariantKeys(variantGroups?: VariantGroup[]): string[] {
  if (!variantGroups || variantGroups.length === 0) return [];
  const sorted = [...variantGroups]
    .filter((g) => g.name.trim() && g.options.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (sorted.length === 0) return [];

  let acc: Record<string, string>[] = [{}];
  for (const g of sorted) {
    const next: Record<string, string>[] = [];
    for (const prev of acc) {
      for (const opt of g.options) {
        if (!opt.trim()) continue;
        next.push({ ...prev, [g.name]: opt });
      }
    }
    acc = next;
  }
  return acc.map((s) => buildVariantKey(s)).filter(Boolean);
}

export function sumVariantStock(variantStock?: Record<string, number> | null): number {
  if (!variantStock) return 0;
  let total = 0;
  for (const v of Object.values(variantStock)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) total += Math.floor(v);
  }
  return total;
}

export function hasVariantStockMap(product: Pick<Product, 'variantStock'>): boolean {
  return !!product.variantStock && Object.keys(product.variantStock).length > 0;
}

/**
 * Devuelve el stock disponible para una selección concreta, o `null` si no aplica seguimiento.
 * Si el producto usa `variantStock`, consulta la combinación exacta; si no, usa `product.stock`.
 */
export function getAvailableStock(
  product: Pick<Product, 'stockTracked' | 'stock' | 'soldOut' | 'variantStock'>,
  selections?: Record<string, string>
): number | null {
  if (product.soldOut) return 0;
  if (!product.stockTracked) return null;
  if (hasVariantStockMap(product)) {
    const key = buildVariantKey(selections);
    if (!key) return product.stock ?? 0;
    const val = product.variantStock![key];
    return typeof val === 'number' ? Math.max(0, val) : 0;
  }
  return product.stock ?? null;
}

export const LOW_STOCK_THRESHOLD = 3;
