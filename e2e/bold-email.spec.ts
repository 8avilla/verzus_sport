import { test, expect, request as pwRequest, APIRequestContext, Page } from '@playwright/test';
import crypto from 'node:crypto';
import { getOrder, getStockProduct, reseed, withDb } from './helpers';

const BOLD_SECRET = 'e2e-bold-secret';
const LIVE = process.env.TEST_LIVE_MAIL === '1' && !!process.env.LIVE_EMAIL_TO;
const LIVE_TO = process.env.LIVE_EMAIL_TO ?? '';

const sign = (raw: string, secret = BOLD_SECRET) => crypto.createHmac('sha256', secret).update(raw).digest('hex');

async function webhook(
  request: APIRequestContext,
  body: unknown,
  opts: { signature?: string | null; raw?: string } = {}
) {
  const raw = opts.raw ?? JSON.stringify(body);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const signature = opts.signature === undefined ? sign(raw) : opts.signature;
  if (signature !== null) headers['bold-signature'] = signature;
  return request.post('/api/checkout/bold/webhook', { data: raw, headers });
}
const event = (type: string, reference: string, paymentId = 'PAY-E2E-1') => ({
  type,
  subject: reference,
  time: Date.now() * 1_000_000,
  data: { reference, payment_id: paymentId },
});
const toast = (page: Page, text: string | RegExp) => page.locator('.swal2-toast', { hasText: text });

// ═════════════════ Firma de pago (checkout → Bold) ═════════════════
test.describe('Bold · firma de integridad del checkout', () => {
  test('genera sha256(orderId + monto + divisa + llave secreta)', async ({ request }) => {
    const res = await request.post('/api/checkout/bold/signature', { data: { orderId: 'TEST-X', amount: 130000.4 } });
    expect(res.ok()).toBeTruthy();
    const { signature } = await res.json();
    expect(signature).toBe(crypto.createHash('sha256').update(`TEST-X130000COP${BOLD_SECRET}`).digest('hex'));
  });

  test('valida parámetros', async ({ request }) => {
    expect((await request.post('/api/checkout/bold/signature', { data: { amount: 1000 } })).status()).toBe(400);
    expect((await request.post('/api/checkout/bold/signature', { data: { orderId: 'X' } })).status()).toBe(400);
    expect((await request.post('/api/checkout/bold/signature', { data: { orderId: 'X', amount: 'abc' } })).status()).toBe(400);
  });
});

// ═════════════════ Webhook de Bold ═════════════════
test.describe('Bold · webhook', () => {
  test.beforeEach(() => reseed());

  test('rechaza peticiones sin firma, con firma inválida o con cuerpo alterado', async ({ request }) => {
    const body = event('SALE_APPROVED', 'TEST-BOLD-WEBHOOK');
    expect((await webhook(request, body, { signature: null })).status()).toBe(400);
    expect((await webhook(request, body, { signature: 'deadbeef' })).status()).toBe(400);
    expect((await webhook(request, body, { signature: sign(JSON.stringify(body), 'otra-llave') })).status()).toBe(400);
    // firma válida de un cuerpo distinto
    const tampered = JSON.stringify(event('SALE_APPROVED', 'TEST-BOLD-RECHAZO'));
    expect((await webhook(request, body, { raw: tampered, signature: sign(JSON.stringify(body)) })).status()).toBe(400);
    expect((await getOrder('TEST-BOLD-WEBHOOK'))?.status).toBe('PAGO PENDIENTE');
  });

  test('payload inválido, sin reference u orden inexistente', async ({ request }) => {
    expect((await webhook(request, { foo: 'bar' })).status()).toBe(400);
    expect((await webhook(request, { type: 'SALE_APPROVED', data: {} })).status()).toBe(400);
    // Orden desconocida: 200 para que Bold no reintente (también cubre "Probar el webhook" del panel)
    const unknown = await webhook(request, event('SALE_APPROVED', 'TEST-NO-EXISTE'));
    expect(unknown.status()).toBe(200);
    expect((await unknown.json()).ignored).toBe('order_not_found');
  });

  test('SALE_APPROVED confirma el pedido, descuenta stock una vez y guarda el paymentId', async ({ request }) => {
    expect((await getStockProduct())?.stock).toBe(2);
    const res = await webhook(request, event('SALE_APPROVED', 'TEST-BOLD-WEBHOOK', 'PAY-APROBADO'));
    expect(res.ok()).toBeTruthy();

    const o = await getOrder('TEST-BOLD-WEBHOOK');
    expect(o).toMatchObject({ status: 'CONFIRMADO', stockDecremented: true });
    expect(o?.transactionDetails).toMatchObject({ paymentId: 'PAY-APROBADO', payloadType: 'SALE_APPROVED' });
    expect((await getStockProduct())?.stock).toBe(1);

    // Bold reenvía el mismo evento: debe ser idempotente
    expect((await webhook(request, event('SALE_APPROVED', 'TEST-BOLD-WEBHOOK', 'PAY-APROBADO'))).ok()).toBeTruthy();
    expect((await getStockProduct())?.stock).toBe(1);
    expect((await getOrder('TEST-BOLD-WEBHOOK'))?.status).toBe('CONFIRMADO');
  });

  test('SALE_REJECTED cancela el pedido sin tocar el stock', async ({ request }) => {
    expect((await webhook(request, event('SALE_REJECTED', 'TEST-BOLD-RECHAZO', 'PAY-RECHAZADO'))).ok()).toBeTruthy();
    const o = await getOrder('TEST-BOLD-RECHAZO');
    expect(o?.status).toBe('CANCELADO');
    expect(o?.stockDecremented).not.toBe(true);
    expect((await getStockProduct())?.stock).toBe(2);
  });

  test('otros tipos de evento no cambian el estado', async ({ request }) => {
    expect((await webhook(request, event('VOID_APPROVED', 'TEST-BOLD-WEBHOOK'))).ok()).toBeTruthy();
    expect((await getOrder('TEST-BOLD-WEBHOOK'))?.status).toBe('PAGO PENDIENTE');
  });

  test('pedido ya confirmado a mano: solo se guarda el paymentId', async ({ request }) => {
    expect((await getOrder('TEST-PAGADO'))?.transactionDetails).toBeUndefined();
    expect((await webhook(request, event('SALE_APPROVED', 'TEST-PAGADO', 'PAY-TARDIO'))).ok()).toBeTruthy();
    const o = await getOrder('TEST-PAGADO');
    expect(o?.status).toBe('CONFIRMADO');
    expect(o?.transactionDetails?.paymentId).toBe('PAY-TARDIO');
  });
});

// ═════════════════ Sincronización con Bold (API simulada) ═════════════════
test.describe('Bold · sincronización', () => {
  test.beforeEach(() => reseed());

  const pendingReal = () =>
    withDb(db => db.collection('orders').countDocuments({ orderId: { $not: /^TEST-/ }, status: 'PAGO PENDIENTE' }));

  test('confirma solo lo que Bold reporta aprobado y no toca los demás pendientes', async ({ request }) => {
    const before = await pendingReal();
    const res = await request.post('/api/admin/sync-bold');
    expect(res.ok(), await res.text()).toBeTruthy();
    const json = await res.json();

    const mine = json.results.find((r: { orderId: string }) => r.orderId === 'TEST-BOLD-SYNC');
    expect(mine).toMatchObject({ boldStatus: 'APPROVED', newStatus: 'CONFIRMADO' });
    const rejected = json.results.find((r: { orderId: string }) => r.orderId === 'TEST-BOLD-RECHAZO');
    expect(rejected).toMatchObject({ boldStatus: 'REJECTED', newStatus: 'CANCELADO' });

    const o = await getOrder('TEST-BOLD-SYNC');
    expect(o).toMatchObject({ status: 'CONFIRMADO', stockDecremented: true });
    expect(o?.transactionDetails?.paymentId).toBe('FAKE-TX-APPROVED');
    expect((await getOrder('TEST-BOLD-RECHAZO'))?.status).toBe('CANCELADO');
    // El resto (pedidos reales de la copia) reciben 404 del Bold simulado: nada cambia
    expect(await pendingReal()).toBe(before);
    // Sin sesión ni secreto de cron: no autorizado
    const anon = await pwRequest.newContext({ baseURL: `http://localhost:${process.env.TEST_PORT ?? 3091}`, storageState: { cookies: [], origins: [] } });
    expect((await anon.post('/api/admin/sync-bold')).status()).toBe(401);
    await anon.dispose();
  });

  test('desde la UI: "Actualizar" confirma el pedido y avisa', async ({ page }) => {
    await page.goto('/admin/pedidos/v2');
    await expect(page.getByTestId('order-card').first()).toBeVisible();
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(toast(page, /pedido\(s\) actualizados desde Bold/)).toBeVisible();
    await expect(page.locator('[data-testid="order-card"][data-order-id="TEST-BOLD-SYNC"]')).toContainText('Pagado');
    expect((await getOrder('TEST-BOLD-SYNC'))?.status).toBe('CONFIRMADO');
  });
});

// ═════════════════ Correos REALES (solo con TEST_LIVE_MAIL=1 y LIVE_EMAIL_TO) ═════════════════
test.describe('Correo real · Mailgun → LIVE_EMAIL_TO', () => {
  test.skip(!LIVE, 'Define TEST_LIVE_MAIL=1 y LIVE_EMAIL_TO=<correo> para enviar correos reales');
  test.beforeEach(() => reseed());

  test('los pedidos de prueba usan solo la dirección autorizada', async () => {
    const emails = await withDb(db =>
      db.collection('orders').distinct('shippingDetails.email', { orderId: /^TEST-/, 'shippingDetails.email': { $ne: '' } })
    );
    expect(emails).toEqual([LIVE_TO]);
  });

  test('1 · webhook SALE_APPROVED → correo "pedido confirmado"', async ({ request }) => {
    expect((await webhook(request, event('SALE_APPROVED', 'TEST-BOLD-WEBHOOK', 'PAY-LIVE-1'))).ok()).toBeTruthy();
    expect((await getOrder('TEST-BOLD-WEBHOOK'))?.status).toBe('CONFIRMADO');
    await new Promise(r => setTimeout(r, 4000)); // el envío es asíncrono: damos tiempo a Mailgun
  });

  test('2 · correo "pedido confirmado" desde el gestor (CONFIRMADO)', async ({ request }) => {
    const res = await request.post('/api/admin/orders/send-email', { data: { orderIds: ['TEST-PAGADO'] } });
    expect(await res.json()).toEqual({ sent: 1, failed: 0 });
  });

  test('3 · correo "en preparación" desde el gestor', async ({ request }) => {
    const res = await request.post('/api/admin/orders/send-email', { data: { orderIds: ['TEST-PREP'] } });
    expect(await res.json()).toEqual({ sent: 1, failed: 0 });
  });

  test('4 · correo "enviado" con guía, usando el botón del drawer', async ({ page }) => {
    await page.goto('/admin/pedidos/v2');
    await page.getByRole('button', { name: 'Ver todos' }).click();
    await page.locator('[data-testid="order-card"][data-order-id="TEST-ENVIADO"]').getByRole('button', { name: 'Gestionar' }).click();
    await page.getByTestId('order-drawer').getByRole('button', { name: 'Enviar correo al cliente' }).click();
    await expect(toast(page, 'Correos enviados: 1. Fallidos: 0.')).toBeVisible({ timeout: 30_000 });
  });

  test('5 · pedido por WhatsApp con email → correo "pedido recibido"', async ({ request }) => {
    const res = await request.post('/api/orders', {
      data: {
        items: [{ product: { id: 'x', name: 'TEST Gorra', category: 'test', price: 30000, images: [], variantGroups: [] }, quantity: 1, selections: { Color: 'Negro' } }],
        totalPrice: 40000,
        shippingPrice: 10000,
        paymentMethod: 'WHATSAPP',
        shippingDetails: { name: 'PRUEBA Pedido recibido', address: 'Calle 1 # 2-3', department: 'Antioquia', city: 'Medellín', phone: '3000000099', email: LIVE_TO },
      },
    });
    expect(res.status()).toBe(201);
    const { orderId } = await res.json();
    await new Promise(r => setTimeout(r, 4000));
    await withDb(db => db.collection('orders').deleteOne({ orderId })); // limpieza: no deja pedidos MARO-* en la copia
  });
});
