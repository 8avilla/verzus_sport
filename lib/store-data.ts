import { cache } from 'react';
import { unstable_cache, revalidateTag, revalidatePath } from 'next/cache';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { Product, CategoryDoc } from '@/types';

// Tags de caché. Cualquier escritura sobre estas colecciones debe llamar a invalidate().
export const TAGS = {
  products: 'products',
  categories: 'categories',
  settings: 'settings',
  dashboard: 'dashboard',
} as const;

type Tag = (typeof TAGS)[keyof typeof TAGS];

// Respaldo por tiempo por si alguna escritura olvida invalidar (p. ej. cambios directos en Atlas).
const SAFETY_REVALIDATE = 60;

/** Expira de inmediato las entradas con esos tags (la siguiente visita recalcula). */
export function invalidate(...tags: Tag[]) {
  for (const t of tags) revalidateTag(t, { expire: 0 });
  // Refuerzo: además de los tags, se invalidan las páginas de la tienda que muestran estos datos, para que
  // la primera visita después de un cambio ya vea el contenido nuevo (y no una copia anterior mientras se regenera).
  if (tags.some(t => t === TAGS.products || t === TAGS.categories || t === TAGS.settings)) {
    revalidatePath('/');
    revalidatePath('/equipo/[slug]', 'page');
    revalidatePath('/producto/[id]', 'page');
  }
}

function mapProduct(doc: Record<string, unknown> & { _id: ObjectId }): Product {
  return {
    id: doc._id.toString(),
    name: doc.name as string,
    category: doc.category as string,
    price: doc.price as number,
    description: doc.description as string,
    images: (doc.images as string[] | undefined) ?? [],
    variantGroups: (doc.variantGroups as Product['variantGroups']) ?? [],
    active: doc.active !== false,
    freeShipping: doc.freeShipping === true,
    soldOut: doc.soldOut === true,
    showPopup: doc.showPopup === true,
    popupImage: (doc.popupImage as string) ?? '',
    stock: (doc.stock as number | null) ?? null,
    stockTracked: doc.stockTracked === true,
    variantStock: (doc.variantStock as Record<string, number> | undefined) ?? undefined,
    lastUnits: doc.lastUnits === true,
  };
}

export const getActiveProducts = unstable_cache(
  async (): Promise<Product[]> => {
    const db = await getDb();
    const docs = await db
      .collection('products')
      .find({ active: { $ne: false } })
      .sort({ position: 1, createdAt: -1 })
      .toArray();
    return docs.map(d => mapProduct(d as never));
  },
  ['store-active-products'],
  { tags: [TAGS.products], revalidate: SAFETY_REVALIDATE }
);

export const getCategories = unstable_cache(
  async (): Promise<CategoryDoc[]> => {
    const db = await getDb();
    const docs = await db.collection('categories').find({}).sort({ order: 1, name: 1 }).toArray();
    return docs.map(doc => ({
      id: doc._id.toString(),
      name: doc.name as string,
      slug: doc.slug as string,
    }));
  },
  ['store-categories'],
  { tags: [TAGS.categories], revalidate: SAFETY_REVALIDATE }
);

const getProductCached = unstable_cache(
  async (id: string): Promise<Product | null> => {
    const db = await getDb();
    const doc = await db.collection('products').findOne({ _id: new ObjectId(id) });
    return doc ? mapProduct(doc as never) : null;
  },
  ['store-product'],
  { tags: [TAGS.products], revalidate: SAFETY_REVALIDATE }
);

/** Producto por id. cache() de React evita repetir la lectura entre generateMetadata y la página. */
export const getProduct = cache(async (id: string): Promise<Product | null> => {
  if (!ObjectId.isValid(id)) return null;
  try {
    return await getProductCached(id);
  } catch {
    return null;
  }
});

export const getAnnouncement = unstable_cache(
  async (): Promise<{ text: string; enabled: boolean } | null> => {
    const db = await getDb();
    const doc = await db.collection('settings').findOne({ _id: 'main' as unknown as ObjectId });
    return (doc?.announcement as { text: string; enabled: boolean } | undefined) ?? null;
  },
  ['store-announcement'],
  { tags: [TAGS.settings], revalidate: SAFETY_REVALIDATE }
);
