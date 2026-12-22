import type { VariantGroup } from '@/types';
import { sumVariantStock } from '@/lib/variant-stock';

export const NAME_MIN = 3;
export const NAME_MAX = 100;
export const DESC_MAX = 300;

export type ProductInput = {
  name: string;
  category: string;
  price: number;
  purchaseCost: number | null;
  description: string;
  images: string[];
  variantGroups: VariantGroup[];
  active: boolean;
  freeShipping: boolean;
  soldOut: boolean;
  showPopup: boolean;
  popupImage: string;
  /** undefined = el cliente no envió stock (no se debe pisar el valor guardado). */
  stock: number | null | undefined;
  stockTracked: boolean;
  variantStock?: Record<string, number>;
  lastUnits: boolean;
};

type Result = { ok: true; value: ProductInput } | { ok: false; error: string };

const bool = (v: unknown, def = false) => (typeof v === 'boolean' ? v : def);

/**
 * Valida y normaliza el cuerpo de POST/PUT de productos con una lista blanca de campos
 * (ignora cualquier otro campo: _id, id, createdAt, roles, etc.).
 */
export function parseProductInput(raw: unknown): Result {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Cuerpo inválido' };
  const d = raw as Record<string, unknown>;

  if (typeof d.name !== 'string') return { ok: false, error: 'Nombre inválido' };
  const name = d.name.trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) return { ok: false, error: `El nombre debe tener entre ${NAME_MIN} y ${NAME_MAX} caracteres` };

  if (typeof d.category !== 'string' || !d.category.trim()) return { ok: false, error: 'Categoría obligatoria' };

  const price = typeof d.price === 'string' && d.price.trim() !== '' ? Number(d.price) : d.price;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return { ok: false, error: 'El precio debe ser mayor a 0' };

  const description = d.description === undefined || d.description === null ? '' : d.description;
  if (typeof description !== 'string' || description.length > DESC_MAX) return { ok: false, error: `La descripción admite máximo ${DESC_MAX} caracteres` };

  if (!Array.isArray(d.images) || d.images.length === 0 || !d.images.every(i => typeof i === 'string' && i.length > 0 && i.length <= 2000)) {
    return { ok: false, error: 'Se requiere al menos una imagen válida' };
  }

  let purchaseCost: number | null = null;
  if (d.purchaseCost === undefined || d.purchaseCost === null || d.purchaseCost === '') {
    return { ok: false, error: 'El costo de compra es obligatorio' };
  }
  {
    const c = Number(d.purchaseCost);
    if (!Number.isFinite(c) || c < 0) return { ok: false, error: 'Costo de compra inválido' };
    purchaseCost = c;
  }

  let stock: number | null | undefined = undefined;
  if (d.stock === null || d.stock === '') stock = null;
  else if (d.stock !== undefined) {
    const s = Number(d.stock);
    if (!Number.isFinite(s) || s < 0) return { ok: false, error: 'Stock inválido' };
    stock = Math.floor(s);
  }

  const vg = d.variantGroups ?? [];
  if (!Array.isArray(vg)) return { ok: false, error: 'Variantes inválidas' };
  const variantGroups: VariantGroup[] = [];
  for (const g of vg) {
    if (!g || typeof g !== 'object') return { ok: false, error: 'Variantes inválidas' };
    const { name: gn, options } = g as { name?: unknown; options?: unknown };
    if (typeof gn !== 'string' || !gn.trim() || !Array.isArray(options) || !options.every(o => typeof o === 'string' && o.trim())) {
      return { ok: false, error: 'Variantes inválidas' };
    }
    variantGroups.push({ name: gn.trim(), options: (options as string[]).map(o => o.trim()) });
  }

  let variantStock: Record<string, number> | undefined = undefined;
  if (d.variantStock && typeof d.variantStock === 'object' && !Array.isArray(d.variantStock)) {
    const clean: Record<string, number> = {};
    for (const [k, val] of Object.entries(d.variantStock as Record<string, unknown>)) {
      if (!k.trim() || /[.$]/.test(k)) continue;
      const n = Number(val);
      if (!Number.isFinite(n) || n < 0) return { ok: false, error: `Stock inválido para variante ${k}` };
      clean[k] = Math.floor(n);
    }
    if (Object.keys(clean).length > 0) {
      variantStock = clean;
      stock = sumVariantStock(clean);
    }
  }

  return {
    ok: true,
    value: {
      name,
      category: d.category.trim(),
      price,
      purchaseCost,
      description,
      images: d.images as string[],
      variantGroups,
      active: bool(d.active, true),
      freeShipping: bool(d.freeShipping),
      soldOut: bool(d.soldOut),
      showPopup: bool(d.showPopup),
      popupImage: typeof d.popupImage === 'string' ? d.popupImage : '',
      stock,
      stockTracked: bool(d.stockTracked),
      ...(variantStock ? { variantStock } : {}),
      lastUnits: bool(d.lastUnits),
    },
  };
}

/**
 * Reglas que dependen de la base: la categoría debe existir y el nombre no puede repetirse
 * (sin distinguir mayúsculas ni espacios a los lados). `excludeId` = el producto que se está editando.
 */
export async function checkProductRefs(
  db: import('mongodb').Db,
  value: Pick<ProductInput, 'name' | 'category'>,
  excludeId?: string
): Promise<Response | null> {
  const cat = await db.collection('categories').findOne({ slug: value.category }, { projection: { _id: 1 } });
  if (!cat) return Response.json({ error: 'La categoría no existe' }, { status: 400 });

  const { ObjectId } = await import('mongodb');
  const dup = await db
    .collection('products')
    .findOne(
      { name: value.name, ...(excludeId ? { _id: { $ne: new ObjectId(excludeId) } } : {}) },
      { collation: { locale: 'es', strength: 2 }, projection: { _id: 1 } }
    );
  if (dup) return Response.json({ error: 'Ya existe un producto con ese nombre' }, { status: 409 });
  return null;
}
