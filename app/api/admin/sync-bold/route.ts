import { invalidate, TAGS } from '@/lib/store-data';
import { getDb } from '@/lib/mongodb';
import { applyBoldOutcome } from '@/lib/bold-status';

// BOLD_API_URL solo se redefine en pruebas (servidor Bold simulado); en producción no se define.
const BOLD_API_URL = process.env.BOLD_API_URL || 'https://payments.api.bold.co/v2/payment-voucher';
const BOLD_API_KEY = process.env.NEXT_PUBLIC_BOLD_API_KEY;

interface BoldTransaction {
  transaction_id?: string;
  reference_id?: string;
  amount?: number;
  currency?: string;
  payment_status?: string;
  payment_method?: string;
  transaction_date?: string;
}

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const hasCronSecret = cronSecret && request.headers.get('x-cron-secret') === cronSecret;
  if (!hasCronSecret) {
    const { checkAuth } = await import('@/lib/crypto');
    const session = await checkAuth();
    if (!session) {
      return Response.json({ error: 'No autorizado' }, { status: 401 });
    }
  }

  if (!BOLD_API_KEY) {
    return Response.json({ error: 'BOLD_API_KEY no configurada' }, { status: 500 });
  }

  const db = await getDb();

  const pendingOrders = await db
    .collection('orders')
    .find({
      paymentMethod: { $in: ['Bold', 'BOLD'] },
      status: { $in: ['PAGO PENDIENTE', 'PENDING', 'PAGO SIN CONFIRMAR'] },
      deleted: { $ne: true },
    })
    .toArray();

  if (pendingOrders.length === 0) {
    return Response.json({ synced: 0, updated: 0, results: [] });
  }

  const results: { orderId: string; boldStatus: string | null; newStatus: string | null; paymentId?: string; error?: string }[] = [];
  let updated = 0;

  await Promise.all(
    pendingOrders.map(async (order) => {
      const url = `${BOLD_API_URL}/${encodeURIComponent(order.orderId)}`;

      try {
        const res = await fetch(url, {
          headers: {
            'Authorization': `x-api-key ${BOLD_API_KEY}`,
            'Content-Type': 'application/json',
          },
        });

        if (res.status === 404) {
          results.push({ orderId: order.orderId, boldStatus: 'NOT_FOUND', newStatus: null });
          return;
        }

        if (!res.ok) {
          const body = await res.text().catch(() => '');
          results.push({ orderId: order.orderId, boldStatus: null, newStatus: null, error: `Bold ${res.status}: ${body.slice(0, 200)}` });
          return;
        }

        const payload = await res.json();
        const data: BoldTransaction = payload.payment || payload;
        const boldStatus = data.payment_status ?? '';
        const newStatus = await applyBoldOutcome(db, order as never, { status: boldStatus, transactionId: data.transaction_id }, 'sync-bold');

        if (newStatus) {
          updated++;
          results.push({ orderId: order.orderId, boldStatus, newStatus, ...(data.transaction_id ? { paymentId: data.transaction_id } : {}) });
        } else {
          results.push({ orderId: order.orderId, boldStatus, newStatus: null });
        }
      } catch (err) {
        results.push({ orderId: order.orderId, boldStatus: null, newStatus: null, error: String(err) });
      }
    })
  );

  invalidate(TAGS.dashboard);
  return Response.json({ synced: pendingOrders.length, updated, results });
}
