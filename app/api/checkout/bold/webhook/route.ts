import { invalidate, TAGS } from '@/lib/store-data';
import { getDb } from '@/lib/mongodb';
import { sendOrderConfirmedEmail } from '@/lib/mail';
import { Order } from '@/types';
import { verifyBoldSignature, getBoldSignature, getBoldReference } from '@/lib/bold-webhook';
import { fetchBoldVoucher, boldStatusToOrder } from '@/lib/bold-status';

// Documentación: https://developers.bold.co/webhook
// - Bold espera un 200 en menos de 2 s; si no, reintenta (15 min, 1 h, 4 h, 8 h, 24 h) y puede enviar duplicados.
// - Eventos: SALE_APPROVED, SALE_REJECTED, VOID_APPROVED, VOID_REJECTED.
export async function POST(request: Request) {
  try {
    const signature = getBoldSignature(request.headers);
    const rawBody = await request.text();

    // En modo de pruebas Bold firma con una llave vacía: la variable debe existir, pero puede estar vacía.
    const secretKey = process.env.BOLD_SECRET_KEY;
    if (secretKey === undefined) {
      console.error('Falta la variable de entorno BOLD_SECRET_KEY');
      return Response.json({ error: 'Error interno del servidor' }, { status: 500 });
    }

    if (!signature) {
      return Response.json({ error: 'Firma ausente' }, { status: 400 });
    }

    if (!verifyBoldSignature(rawBody, signature, secretKey)) {
      console.warn('Firma de Webhook inválida');
      return Response.json({ error: 'Firma inválida' }, { status: 400 });
    }

    let payload: { type?: string; subject?: string; time?: number; data?: Record<string, unknown> };
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return Response.json({ error: 'Payload inválido' }, { status: 400 });
    }

    const { type, data } = payload;
    if (!type || !data || typeof data !== 'object') {
      return Response.json({ error: 'Payload inválido' }, { status: 400 });
    }

    const orderId = getBoldReference(data);
    if (!orderId) {
      return Response.json({ error: 'Falta la referencia (data.metadata.reference)' }, { status: 400 });
    }
    // Sin datos personales en los logs (el payload trae correo, tarjeta enmascarada y titular)
    console.log(`Webhook de Bold validado: ${type} · pedido ${orderId} · pago ${data.payment_id ?? '-'}`);

    const db = await getDb();
    const order = await db.collection('orders').findOne({ orderId });

    if (!order) {
      // 200 para que Bold no reintente (también cubre "Probar el webhook" del panel, que usa referencias ajenas).
      console.warn(`Webhook recibido para una orden inexistente: ${orderId}`);
      return Response.json({ success: true, ignored: 'order_not_found' });
    }

    const paymentId = typeof data.payment_id === 'string' ? data.payment_id : undefined;
    const transactionDetails = { paymentId, subject: payload.subject, time: payload.time, payloadType: type };

    // Anulaciones: se registran para trazabilidad; el cambio de estado/reembolso lo decide una persona.
    if (type === 'VOID_APPROVED' || type === 'VOID_REJECTED') {
      await db.collection('orders').updateOne(
        { orderId },
        { $set: { 'transactionDetails.void': { type, subject: payload.subject, time: payload.time, at: new Date() }, updatedAt: new Date() } }
      );
      invalidate(TAGS.dashboard);
      return Response.json({ success: true });
    }

    let nextStatus = order.status;
    if (type === 'SALE_APPROVED') nextStatus = 'CONFIRMADO';
    else if (type === 'SALE_REJECTED') nextStatus = 'CANCELADO';

    // Con llave vacía (modo de pruebas) la firma la puede calcular cualquiera: el cambio de estado se
    // confirma preguntando a Bold directamente antes de aplicarlo.
    if (secretKey === '' && nextStatus !== order.status) {
      const voucher = await fetchBoldVoucher(orderId);
      if (!voucher || boldStatusToOrder(voucher.status) !== nextStatus) {
        console.warn(`Webhook en modo de pruebas sin confirmación de Bold para ${orderId}: se ignora`);
        return Response.json({ success: true, ignored: 'unverified' });
      }
    }

    if (nextStatus !== order.status) {
      const setFields: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: new Date(),
        transactionDetails,
      };

      if (nextStatus === 'CONFIRMADO' && !order.stockDecremented) {
        setFields.stockDecremented = true;
      }

      await db.collection('orders').updateOne({ orderId }, { $set: setFields });
      console.log(`Pedido ${orderId} actualizado a estado: ${nextStatus}`);

      if (nextStatus === 'CONFIRMADO' && !order.stockDecremented) {
        const { decrementStock } = await import('@/lib/stock');
        await decrementStock(db, order.items as import('@/types').OrderItem[]);
      }

      if (nextStatus === 'CONFIRMADO' && order.shippingDetails?.email) {
        const updatedOrder = { ...order, status: nextStatus } as unknown as Order;
        sendOrderConfirmedEmail(updatedOrder).catch(err =>
          console.error('Error enviando email de confirmación:', err)
        );
      }
    } else if (paymentId && !order.transactionDetails?.paymentId) {
      // El estado ya era correcto (confirmado manualmente antes del webhook, o notificación duplicada):
      // solo guardamos el ID de transacción para trazabilidad.
      await db.collection('orders').updateOne(
        { orderId },
        { $set: { transactionDetails, updatedAt: new Date() } }
      );
      console.log(`Pedido ${orderId}: guardado paymentId Bold sin cambio de estado`);
    }

    invalidate(TAGS.dashboard);
    return Response.json({ success: true });
  } catch (error) {
    console.error('Error al procesar webhook de Bold:', error);
    return Response.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
