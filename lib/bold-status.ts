import type { Db } from 'mongodb';
import { invalidate, TAGS } from '@/lib/store-data';
import { sendOrderConfirmedEmail } from '@/lib/mail';
import type { Order } from '@/types';

// BOLD_API_URL solo se redefine en pruebas (servidor Bold simulado); en producción no se define.
const BOLD_API_URL = process.env.BOLD_API_URL || 'https://payments.api.bold.co/v2/payment-voucher';

export type BoldVoucher = { status: string; transactionId?: string };

export function boldStatusToOrder(status: string): 'CONFIRMADO' | 'CANCELADO' | null {
  const s = status.toUpperCase();
  if (s === 'APPROVED') return 'CONFIRMADO';
  if (s === 'REJECTED' || s === 'VOIDED' || s === 'FAILED' || s === 'CANCELED') return 'CANCELADO';
  return null;
}

/** Consulta a Bold (servidor a servidor) el estado real del pago. null si no hay llave, no existe o falla. */
export async function fetchBoldVoucher(orderId: string): Promise<BoldVoucher | null> {
  const key = process.env.NEXT_PUBLIC_BOLD_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${BOLD_API_URL}/${encodeURIComponent(orderId)}`, {
      headers: { Authorization: `x-api-key ${key}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) return null;
    const payload = await res.json();
    const data = payload.payment || payload;
    return { status: data.payment_status ?? '', transactionId: data.transaction_id };
  } catch {
    return null;
  }
}

/**
 * Aplica a un pedido el resultado verificado de Bold: cambia el estado, guarda el paymentId,
 * descuenta stock una sola vez y envía el correo de confirmación. Devuelve el nuevo estado o null si no cambia nada.
 */
export async function applyBoldOutcome(
  db: Db,
  order: Record<string, unknown> & { orderId: string; status: string },
  voucher: BoldVoucher,
  logTag = 'bold'
): Promise<'CONFIRMADO' | 'CANCELADO' | null> {
  const newStatus = boldStatusToOrder(voucher.status);
  if (!newStatus || newStatus === order.status) return null;

  const first = newStatus === 'CONFIRMADO' && !order.stockDecremented;
  await db.collection('orders').updateOne(
    { orderId: order.orderId },
    {
      $set: {
        status: newStatus,
        updatedAt: new Date(),
        ...(voucher.transactionId ? { 'transactionDetails.paymentId': voucher.transactionId } : {}),
        ...(first ? { stockDecremented: true } : {}),
      },
    }
  );

  if (first) {
    const { decrementStock } = await import('@/lib/stock');
    await decrementStock(db, order.items as import('@/types').OrderItem[]);
  }
  const shipping = order.shippingDetails as { email?: string } | undefined;
  if (newStatus === 'CONFIRMADO' && shipping?.email) {
    sendOrderConfirmedEmail({ ...order, status: newStatus } as unknown as Order).catch(err =>
      console.error(`[${logTag}] email error:`, err)
    );
  }
  invalidate(TAGS.dashboard);
  return newStatus;
}
