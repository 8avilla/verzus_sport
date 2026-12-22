import { invalidate, TAGS } from '@/lib/store-data';
import { Db, ObjectId } from 'mongodb';
import { OrderItem } from '@/types';
import { buildVariantKey, sumVariantStock } from '@/lib/variant-stock';

/** Verifica si hay stock suficiente para todos los ítems antes de crear el pedido. */
export async function checkStockAvailability(
  db: Db,
  items: OrderItem[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const item of items) {
    if (!item.product?.id || !ObjectId.isValid(item.product.id)) continue;
    const doc = await db.collection('products').findOne(
      { _id: new ObjectId(item.product.id) },
      { projection: { name: 1, soldOut: 1, stockTracked: 1, stock: 1, variantStock: 1 } }
    );
    if (!doc) continue;
    if (doc.soldOut === true) {
      return { ok: false, error: `"${doc.name}" está agotado.` };
    }
    if (doc.stockTracked !== true) continue;

    const vStock = doc.variantStock as Record<string, number> | undefined;
    if (vStock && Object.keys(vStock).length > 0) {
      const key = buildVariantKey(item.selections);
      const avail = key ? (vStock[key] ?? 0) : 0;
      if (avail < item.quantity) {
        const label = item.selections ? Object.values(item.selections).join(' / ') : '';
        return {
          ok: false,
          error: avail <= 0
            ? `"${doc.name}" (${label}) está agotado.`
            : `Solo quedan ${avail} unidades de "${doc.name}" (${label}).`,
        };
      }
    } else if (typeof doc.stock === 'number' && doc.stock < item.quantity) {
      return {
        ok: false,
        error: doc.stock <= 0
          ? `"${doc.name}" está agotado.`
          : `Solo quedan ${doc.stock} unidades de "${doc.name}".`,
      };
    }
  }
  return { ok: true };
}

/** Descuenta stock de forma atómica (por variante si existe, o a nivel de producto). */
export async function decrementStock(db: Db, items: OrderItem[]) {
  for (const item of items) {
    try {
      const oid = new ObjectId(item.product.id);
      const doc = await db.collection('products').findOne(
        { _id: oid },
        { projection: { stockTracked: 1, variantStock: 1 } }
      );
      if (!doc || doc.stockTracked !== true) continue;

      const vStock = doc.variantStock as Record<string, number> | undefined;
      const key = buildVariantKey(item.selections);

      if (vStock && Object.keys(vStock).length > 0 && key && typeof vStock[key] === 'number') {
        const field = `variantStock.${key}`;
        const result = await db.collection('products').findOneAndUpdate(
          { _id: oid, stockTracked: true, [field]: { $gte: item.quantity } },
          { $inc: { [field]: -item.quantity, stock: -item.quantity } },
          { returnDocument: 'after' }
        );
        if (result) {
          const total = sumVariantStock(result.variantStock as Record<string, number>);
          await db.collection('products').updateOne(
            { _id: oid },
            { $set: { stock: total, soldOut: total <= 0 } }
          );
        }
      } else {
        const result = await db.collection('products').findOneAndUpdate(
          { _id: oid, stock: { $gt: 0 }, stockTracked: true },
          { $inc: { stock: -item.quantity } },
          { returnDocument: 'after' }
        );
        if (result && typeof result.stock === 'number' && result.stock <= 0) {
          await db.collection('products').updateOne(
            { _id: oid },
            { $set: { soldOut: true, stock: 0 } }
          );
        }
      }
    } catch { /* skip items with invalid IDs */ }
  }
  invalidate(TAGS.products);
}

/** Devuelve el stock al cancelar un pedido previamente descontado. */
export async function restoreStock(db: Db, items: OrderItem[]) {
  for (const item of items) {
    try {
      const oid = new ObjectId(item.product.id);
      const doc = await db.collection('products').findOne(
        { _id: oid },
        { projection: { stockTracked: 1, variantStock: 1 } }
      );
      if (!doc || doc.stockTracked !== true) continue;

      const vStock = doc.variantStock as Record<string, number> | undefined;
      const key = buildVariantKey(item.selections);

      if (vStock && Object.keys(vStock).length > 0 && key) {
        const field = `variantStock.${key}`;
        const result = await db.collection('products').findOneAndUpdate(
          { _id: oid, stockTracked: true },
          { $inc: { [field]: item.quantity, stock: item.quantity }, $set: { soldOut: false } },
          { returnDocument: 'after' }
        );
        if (result) {
          const total = sumVariantStock(result.variantStock as Record<string, number>);
          await db.collection('products').updateOne(
            { _id: oid },
            { $set: { stock: total, soldOut: total <= 0 } }
          );
        }
      } else {
        await db.collection('products').updateOne(
          { _id: oid, stockTracked: true },
          { $inc: { stock: item.quantity }, $set: { soldOut: false } }
        );
      }
    } catch { /* skip items with invalid IDs */ }
  }
  invalidate(TAGS.products);
}
