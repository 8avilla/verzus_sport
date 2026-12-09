import { requireAdmin } from '@/lib/api-auth';
import { getDb } from '@/lib/mongodb';
import { queryOrders } from '@/lib/admin-orders';

export async function GET(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const sp = new URL(request.url).searchParams;
    const valid = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? v : undefined);
    const db = await getDb();
    const result = await queryOrders(db, {
      scope: sp.get('scope') === 'window' ? 'window' : undefined,
      before: valid(sp.get('before')),
      from: valid(sp.get('from')),
      to: valid(sp.get('to')),
      q: sp.get('q') ?? undefined,
      limit: Number(sp.get('limit')) || undefined,
    });
    return Response.json(result);
  } catch (error) {
    console.error('Error al listar pedidos:', error);
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
