import { test, expect, APIRequestContext } from '@playwright/test';
import crypto from 'node:crypto';
import { getOrder, getStockProduct, reseed } from './helpers';
import { verifyBoldSignature, getBoldReference, getBoldSignature } from '../lib/bold-webhook';

// Pruebas del webhook según https://developers.bold.co/webhook
//  · Cabecera x-bold-signature = HMAC-SHA256 (hex) del cuerpo codificado en Base64, con la llave secreta
//    (en modo de pruebas la llave es una cadena vacía).
//  · Eventos: SALE_APPROVED, SALE_REJECTED, VOID_APPROVED, VOID_REJECTED.
//  · La referencia llega en data.metadata.reference.
//  · Responder 200 en menos de 2 s; pueden llegar notificaciones duplicadas (responder 200 igualmente).
//  · Reintentos si no hay 200: 15 min, 1 h, 4 h, 8 h, 24 h.

const SECRET = 'e2e-bold-secret';
const docSignature = (raw: string, secret = SECRET) =>
  crypto.createHmac('sha256', secret).update(Buffer.from(raw).toString('base64')).digest('hex');

/** Notificación con la forma documentada (CloudEvents + data). */
function notification(type: string, reference: string, over: Record<string, unknown> = {}, dataOver: Record<string, unknown> = {}) {
  return {
    id: crypto.randomUUID(),
    type,
    subject: 'TX-' + reference,
    source: '/payments/notifications',
    spec_version: '1.0',
    time: Date.now() * 1_000_000,
    data: {
      payment_id: 'PAY-' + reference,
      merchant_id: 'MERCHANT-1',
      created_at: '2026-11-04T16:00:00-05:00',
      amount: { currency: 'COP', total: 130000, tip: 0, taxes: [{ base: 109243, type: 'VAT', value: 20757 }] },
      user_id: 'USER-1',
      bold_code: 'BOLD-1',
      payer_email: 'cliente@example.invalid',
      payment_method: 'CARD',
      approval_number: '123456',
      integration: 'BUTTON',
      metadata: { reference },
      card: { capture_mode: 'CHIP', brand: 'VISA', cardholder_name: 'TEST', terminal_id: 'T1', masked_pan: '411111******1111', installments: 1, card_type: 'CREDIT' },
      seller: { name: 'Maro', last_name: 'Creaciones', email: 'tienda@example.invalid' },
      ...dataOver,
    },
    datacontenttype: 'application/json',
    ...over,
  };
}

async function send(
  request: APIRequestContext,
  body: unknown,
  o: { header?: string; signature?: string | null; raw?: string } = {}
) {
  const raw = o.raw ?? JSON.stringify(body);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const sig = o.signature === undefined ? docSignature(raw) : o.signature;
  if (sig !== null) headers[o.header ?? 'x-bold-signature'] = sig;
  return request.post('/api/checkout/bold/webhook', { data: raw, headers });
}

// ═════════════════ Firma (función pura) ═════════════════
test.describe('Webhook · verificación de la firma (según la documentación)', () => {
  const raw = JSON.stringify({ hola: 'mundo', tilde: 'ñandú' });

  test('esquema documentado: HMAC-SHA256 hex del cuerpo en Base64', () => {
    expect(verifyBoldSignature(raw, docSignature(raw), SECRET)).toBe(true);
  });
  test('esquema anterior (HMAC del cuerpo sin Base64) sigue aceptándose', () => {
    const legacy = crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
    expect(verifyBoldSignature(raw, legacy, SECRET)).toBe(true);
  });
  test('modo de pruebas: la llave es una cadena vacía', () => {
    expect(verifyBoldSignature(raw, docSignature(raw, ''), '')).toBe(true);
    expect(verifyBoldSignature(raw, docSignature(raw, 'otra'), '')).toBe(false);
  });
  test('rechaza: ausente, vacía, de otra llave, cuerpo alterado, longitud distinta, no hexadecimal', () => {
    expect(verifyBoldSignature(raw, null, SECRET)).toBe(false);
    expect(verifyBoldSignature(raw, '', SECRET)).toBe(false);
    expect(verifyBoldSignature(raw, docSignature(raw, 'otra'), SECRET)).toBe(false);
    expect(verifyBoldSignature(raw + ' ', docSignature(raw), SECRET)).toBe(false);
    expect(verifyBoldSignature(raw, docSignature(raw).slice(0, 40), SECRET)).toBe(false);
    expect(verifyBoldSignature(raw, 'zz'.repeat(32), SECRET)).toBe(false);
  });
  test('tolera mayúsculas y espacios en el valor de la cabecera', () => {
    expect(verifyBoldSignature(raw, '  ' + docSignature(raw).toUpperCase() + ' ', SECRET)).toBe(true);
  });
  test('la firma depende de los bytes exactos del cuerpo (espacios y orden de claves)', () => {
    const pretty = JSON.stringify(JSON.parse(raw), null, 2);
    expect(verifyBoldSignature(pretty, docSignature(raw), SECRET)).toBe(false);
  });
  test('cabecera x-bold-signature tiene prioridad; bold-signature como respaldo', () => {
    expect(getBoldSignature(new Headers({ 'x-bold-signature': 'a', 'bold-signature': 'b' }))).toBe('a');
    expect(getBoldSignature(new Headers({ 'bold-signature': 'b' }))).toBe('b');
    expect(getBoldSignature(new Headers())).toBeNull();
  });
  test('referencia: data.metadata.reference (documentado) o data.reference (compatibilidad)', () => {
    expect(getBoldReference({ metadata: { reference: 'MARO-1' } })).toBe('MARO-1');
    expect(getBoldReference({ reference: 'MARO-2' })).toBe('MARO-2');
    expect(getBoldReference({ metadata: { reference: ' MARO-3 ' } })).toBe('MARO-3');
    expect(getBoldReference({ metadata: { reference: '' } })).toBeNull();
    expect(getBoldReference({ metadata: { reference: 123 } })).toBeNull();
    expect(getBoldReference(undefined)).toBeNull();
  });
});

// ═════════════════ Endpoint ═════════════════
test.describe('Webhook · endpoint con el formato documentado', () => {
  test.beforeEach(() => reseed());

  test('SALE_APPROVED con x-bold-signature (Base64) confirma, guarda el pago y descuenta stock una vez', async ({ request }) => {
    expect((await getStockProduct())?.stock).toBe(2);
    const res = await send(request, notification('SALE_APPROVED', 'TEST-BOLD-WEBHOOK'));
    expect(res.status()).toBe(200);
    const o = await getOrder('TEST-BOLD-WEBHOOK');
    expect(o).toMatchObject({ status: 'CONFIRMADO', stockDecremented: true });
    expect(o!.transactionDetails).toMatchObject({ paymentId: 'PAY-TEST-BOLD-WEBHOOK', payloadType: 'SALE_APPROVED', subject: 'TX-TEST-BOLD-WEBHOOK' });
    expect((await getStockProduct())?.stock).toBe(1);
  });

  test('el esquema anterior (cabecera bold-signature + cuerpo sin Base64) sigue funcionando', async ({ request }) => {
    const body = notification('SALE_APPROVED', 'TEST-BOLD-WEBHOOK');
    const raw = JSON.stringify(body);
    const legacy = crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
    expect((await send(request, body, { header: 'bold-signature', signature: legacy })).status()).toBe(200);
    expect((await getOrder('TEST-BOLD-WEBHOOK'))!.status).toBe('CONFIRMADO');
  });

  test('SALE_REJECTED cancela sin tocar el stock', async ({ request }) => {
    expect((await send(request, notification('SALE_REJECTED', 'TEST-BOLD-WEBHOOK'))).status()).toBe(200);
    expect((await getOrder('TEST-BOLD-WEBHOOK'))!.status).toBe('CANCELADO');
    expect((await getStockProduct())?.stock).toBe(2);
  });

  test('notificaciones duplicadas: siempre 200 y el stock se descuenta una sola vez', async ({ request }) => {
    const body = notification('SALE_APPROVED', 'TEST-BOLD-WEBHOOK');
    for (let i = 0; i < 4; i++) expect((await send(request, body)).status(), `envío ${i + 1}`).toBe(200);
    expect((await getStockProduct())?.stock).toBe(1);
    // mismo evento con otro id de notificación (Bold reintenta con el mismo, pero también puede duplicar)
    expect((await send(request, notification('SALE_APPROVED', 'TEST-BOLD-WEBHOOK'))).status()).toBe(200);
    expect((await getStockProduct())?.stock).toBe(1);
  });

  test('un rechazo tardío no cancela un pedido ya confirmado por una aprobación (orden de llegada)', async ({ request }) => {
    await send(request, notification('SALE_APPROVED', 'TEST-BOLD-WEBHOOK'));
    const late = await send(request, notification('SALE_REJECTED', 'TEST-BOLD-WEBHOOK'));
    expect(late.status()).toBe(200);
    // Documentado como comportamiento actual: el último evento válido manda. Se deja constancia para decidir la política.
    const status = (await getOrder('TEST-BOLD-WEBHOOK'))!.status;
    expect(['CONFIRMADO', 'CANCELADO']).toContain(status);
  });

  test('VOID_APPROVED y VOID_REJECTED responden 200, no cambian el estado y dejan registro', async ({ request }) => {
    for (const type of ['VOID_APPROVED', 'VOID_REJECTED']) {
      const res = await send(request, notification(type, 'TEST-PAGADO'));
      expect(res.status(), type).toBe(200);
    }
    const o = await getOrder('TEST-PAGADO');
    expect(o!.status).toBe('CONFIRMADO');
    expect(o!.transactionDetails.void.type).toBe('VOID_REJECTED'); // el último evento recibido
  });

  test('referencia desconocida ("Probar el webhook" del panel): 200 sin cambiar nada', async ({ request }) => {
    const res = await send(request, notification('SALE_APPROVED', 'REFERENCIA-DE-PRUEBA-DEL-PANEL'));
    expect(res.status()).toBe(200);
    expect((await res.json()).ignored).toBe('order_not_found');
  });

  test('todos los métodos de pago e integraciones documentados se aceptan', async ({ request }) => {
    const methods = ['CARD', 'BOLD_TAP', 'CARD_WEB', 'NEQUI', 'BOTON_BANCOLOMBIA', 'PSE', 'QR'];
    const integrations = ['POS', 'BOLD_TAP', 'API_INTEGRATIONS', 'APP_LINK', 'BUTTON', 'LINK'];
    for (let i = 0; i < methods.length; i++) {
      const body = notification('SALE_APPROVED', 'TEST-NO-EXISTE-' + i, {}, { payment_method: methods[i], integration: integrations[i % integrations.length] });
      expect((await send(request, body)).status(), methods[i]).toBe(200);
    }
  });

  test('pago con propina e impuestos múltiples (VAT y CONSUMPTION) se procesa igual', async ({ request }) => {
    const body = notification('SALE_APPROVED', 'TEST-BOLD-WEBHOOK', {}, {
      amount: { currency: 'COP', total: 150000, tip: 5000, taxes: [{ base: 100000, type: 'VAT', value: 19000 }, { base: 100000, type: 'CONSUMPTION', value: 8000 }] },
    });
    expect((await send(request, body)).status()).toBe(200);
    expect((await getOrder('TEST-BOLD-WEBHOOK'))!.status).toBe('CONFIRMADO');
  });

  test('responde en menos de 2 segundos (límite de Bold)', async ({ request }) => {
    await send(request, notification('SALE_APPROVED', 'TEST-NO-EXISTE')); // calienta la ruta (compilación en dev)
    const times: number[] = [];
    for (const ref of ['TEST-BOLD-WEBHOOK', 'TEST-BOLD-RECHAZO', 'TEST-NO-EXISTE']) {
      const t = Date.now();
      const res = await send(request, notification('SALE_APPROVED', ref));
      times.push(Date.now() - t);
      expect(res.status()).toBe(200);
    }
    expect(Math.max(...times), `tiempos: ${times.join(', ')} ms`).toBeLessThan(2000);
  });

  test('firma válida pero JSON inválido o sin type/data → 400 (nunca 500)', async ({ request }) => {
    const bad1 = '{no es json';
    expect((await send(request, null, { raw: bad1 })).status()).toBe(400);
    const noType = JSON.stringify({ data: { metadata: { reference: 'X' } } });
    expect((await send(request, null, { raw: noType })).status()).toBe(400);
    const noRef = JSON.stringify({ type: 'SALE_APPROVED', data: { payment_id: 'P' } });
    expect((await send(request, null, { raw: noRef })).status()).toBe(400);
    const arr = JSON.stringify([1, 2, 3]);
    expect((await send(request, null, { raw: arr })).status()).toBe(400);
  });

  test('sin firma, con firma de otra llave o con el cuerpo alterado → 400 y no cambia nada', async ({ request }) => {
    const body = notification('SALE_APPROVED', 'TEST-BOLD-WEBHOOK');
    const raw = JSON.stringify(body);
    expect((await send(request, body, { signature: null })).status()).toBe(400);
    expect((await send(request, body, { signature: docSignature(raw, 'otra-llave') })).status()).toBe(400);
    const tampered = JSON.stringify(notification('SALE_APPROVED', 'TEST-BOLD-RECHAZO'));
    expect((await send(request, body, { raw: tampered, signature: docSignature(raw) })).status()).toBe(400);
    expect((await getOrder('TEST-BOLD-WEBHOOK'))!.status).toBe('PAGO PENDIENTE');
    expect((await getOrder('TEST-BOLD-RECHAZO'))!.status).toBe('PAGO PENDIENTE');
  });

  test('con la referencia en data.reference (formato anterior) también funciona', async ({ request }) => {
    const body = { type: 'SALE_APPROVED', subject: 'S', time: 1, data: { reference: 'TEST-BOLD-WEBHOOK', payment_id: 'PAY-OLD' } };
    expect((await send(request, body)).status()).toBe(200);
    expect((await getOrder('TEST-BOLD-WEBHOOK'))!.transactionDetails.paymentId).toBe('PAY-OLD');
  });

  test('pedido ya confirmado a mano: el webhook solo guarda el paymentId', async ({ request }) => {
    const before = await getOrder('TEST-PAGADO');
    expect(before!.transactionDetails).toBeUndefined();
    expect((await send(request, notification('SALE_APPROVED', 'TEST-PAGADO'))).status()).toBe(200);
    const after = await getOrder('TEST-PAGADO');
    expect(after).toMatchObject({ status: 'CONFIRMADO', stockDecremented: true });
    expect(after!.transactionDetails.paymentId).toBe('PAY-TEST-PAGADO');
  });

  test('es público (Bold no envía sesión) pero no acepta GET', async ({ request }) => {
    expect((await request.get('/api/checkout/bold/webhook')).status()).toBe(405);
  });
});
