import { requireAdminRole } from '@/lib/api-auth';
import { invalidate, TAGS } from '@/lib/store-data';
import { getDb } from '@/lib/mongodb';

const DEFAULT: Record<string, unknown> = {
  announcement: { text: 'Colección Oficial · Envíos a toda Colombia · Pago Seguro con Bold · Productos Originales', enabled: true },
  whatsapp: '3128977257',
  instagram: '',
  tiktok: '',
  facebook: '',
  storeInfo: {
    name: 'Maro Creaciones',
    description: 'La tienda oficial de Maro Creaciones.',
    logoUrl: '/logo.png',
  },
  shipping: {
    baseCost: 15000,
    freeThreshold: 250000,
    enabled: true,
  },
  integrations: {
    boldSandbox: true,
    adminEmail: '',
  }
};

export async function GET() {
  const denied = await requireAdminRole();
  if (denied) return denied;
  const db = await getDb();
  const doc = await db.collection('settings').findOne({ _id: 'main' as unknown as import('mongodb').ObjectId });
  const { _id, ...rest } = (doc ?? {}) as Record<string, unknown>;
  return Response.json({ ...DEFAULT, ...rest });
}

export async function PUT(request: Request) {
  const denied = await requireAdminRole();
  if (denied) return denied;
  const db = await getDb();
  const body = await request.json();
  await db.collection('settings').updateOne(
    { _id: 'main' as unknown as import('mongodb').ObjectId },
    { $set: { ...body, updatedAt: new Date() } },
    { upsert: true }
  );
  invalidate(TAGS.settings);
  return Response.json({ ok: true });
}
