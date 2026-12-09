import { invalidate, TAGS } from '@/lib/store-data';
import { getDb } from '@/lib/mongodb';
import { requireAdmin, readJson } from '@/lib/api-auth';
import { checkAuth } from '@/lib/crypto';
import { parseProductInput, checkProductRefs } from '@/lib/product-input';

export async function GET() {
  // Público: solo productos visibles y sin datos internos (costo del proveedor). Admin: todo.
  const isAdmin = !!(await checkAuth());
  const db = await getDb();
  const docs = await db
    .collection('products')
    .find(isAdmin ? {} : { active: { $ne: false } })
    .sort({ position: 1, createdAt: -1 })
    .toArray();
  const products = docs.map(({ _id, purchaseCost, ...rest }) => ({ ...rest, ...(isAdmin ? { purchaseCost } : {}), id: _id.toString() }));
  return Response.json(products);
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const parsed = parseProductInput(await readJson(request));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const db = await getDb();
  const refs = await checkProductRefs(db, parsed.value);
  if (refs) return refs;
  const now = new Date();
  const result = await db.collection('products').insertOne({
    ...parsed.value,
    stock: parsed.value.stock ?? null,
    createdAt: now,
    updatedAt: now,
  });

  invalidate(TAGS.products);
  return Response.json({ id: result.insertedId.toString() }, { status: 201 });
}
