import { invalidate, TAGS } from '@/lib/store-data';
import { getDb } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requireAdmin, readJson } from '@/lib/api-auth';
import { checkAuth } from '@/lib/crypto';
import { parseProductInput, checkProductRefs } from '@/lib/product-input';

type Context = { params: Promise<{ id: string }> };

const badId = () => Response.json({ error: 'ID inválido' }, { status: 400 });

export async function PUT(request: Request, { params }: Context) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await params;
  if (!ObjectId.isValid(id)) return badId();

  const parsed = parseProductInput(await readJson(request));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const db = await getDb();
  const refs = await checkProductRefs(db, parsed.value, id);
  if (refs) return refs;
  const res = await db.collection('products').updateOne(
    { _id: new ObjectId(id) },
    { $set: { ...Object.fromEntries(Object.entries(parsed.value).filter(([, v]) => v !== undefined)), updatedAt: new Date() } }
  );
  if (res.matchedCount === 0) return Response.json({ error: 'Not found' }, { status: 404 });

  invalidate(TAGS.products);
  return Response.json({ ok: true });
}

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!ObjectId.isValid(id)) return badId();
  const db = await getDb();
  const doc = await db.collection('products').findOne({ _id: new ObjectId(id) });
  const isAdmin = !!(await checkAuth());
  if (!doc || (!isAdmin && doc.active === false)) return Response.json({ error: 'Not found' }, { status: 404 });
  const { _id, purchaseCost, ...rest } = doc;
  return Response.json({ ...rest, ...(isAdmin ? { purchaseCost } : {}), id: _id.toString() });
}

export async function PATCH(request: Request, { params }: Context) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await params;
  if (!ObjectId.isValid(id)) return badId();
  const data = (await readJson(request)) as Record<string, unknown> | undefined;
  if (!data || typeof data !== 'object') return Response.json({ error: 'Cuerpo inválido' }, { status: 400 });

  const update: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof data.active === 'boolean') update.active = data.active;
  if (typeof data.price === 'number' && data.price > 0) update.price = data.price;
  if (data.stock !== undefined) update.stock = typeof data.stock === 'number' ? Math.max(0, data.stock) : null;
  if (typeof data.stockTracked === 'boolean') update.stockTracked = data.stockTracked;

  const db = await getDb();
  const res = await db.collection('products').updateOne({ _id: new ObjectId(id) }, { $set: update });
  if (res.matchedCount === 0) return Response.json({ error: 'Not found' }, { status: 404 });

  invalidate(TAGS.products);
  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Context) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const { id } = await params;
  if (!ObjectId.isValid(id)) return badId();
  const db = await getDb();
  const res = await db.collection('products').deleteOne({ _id: new ObjectId(id) });
  if (res.deletedCount === 0) return Response.json({ error: 'Not found' }, { status: 404 });
  invalidate(TAGS.products);
  return Response.json({ ok: true });
}
