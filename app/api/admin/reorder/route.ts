import { invalidate, TAGS } from '@/lib/store-data';
import { getDb } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requireAdmin, readJson } from '@/lib/api-auth';

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const body = (await readJson(request)) as { collection?: string; ids?: unknown[] } | undefined;
  const collection = body?.collection;
  const ids = body?.ids;

  if (!collection || !Array.isArray(ids) || !ids.every(i => typeof i === 'string' && ObjectId.isValid(i))) {
    return Response.json({ error: 'Datos inválidos' }, { status: 400 });
  }

  if (!['products', 'categories'].includes(collection)) {
    return Response.json({ error: 'Colección no permitida' }, { status: 400 });
  }

  const positionField = collection === 'categories' ? 'order' : 'position';
  const db = await getDb();

  await db.collection(collection).bulkWrite(
    (ids as string[]).map((id, index) => ({
      updateOne: {
        filter: { _id: new ObjectId(id) },
        update: { $set: { [positionField]: index } },
      },
    })),
    { ordered: false }
  );

  invalidate(collection === 'categories' ? TAGS.categories : TAGS.products);
  return Response.json({ ok: true });
}
