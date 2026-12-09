import { test, expect, APIRequestContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { reseed, withDb, getOrder, signSession } from './helpers';

// Módulo N del plan (PLAN-admin-general.md): ningún endpoint de administración responde sin sesión.
// Los endpoints públicos (los que usa la tienda) quedan abiertos y se comprueban aparte.

const ID = '000000000000000000000000';
const anonCtx = (playwright: import('@playwright/test').PlaywrightWorkerArgs['playwright'], baseURL: string) =>
  playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });

test.describe('N · anónimo no puede usar la administración (401)', () => {
  test.beforeAll(() => reseed());
  test.use({ storageState: { cookies: [], origins: [] } });

  const calls: [string, string, (r: APIRequestContext) => Promise<{ status(): number }>][] = [
    ['POST /api/categorias', '', r => r.post('/api/categorias', { data: { name: 'TEST X', slug: 'test-x' } })],
    ['PUT /api/categorias/[id]', '', r => r.put(`/api/categorias/${ID}`, { data: { name: 'x', slug: 'x' } })],
    ['DELETE /api/categorias/[id]', '', r => r.delete(`/api/categorias/${ID}`)],
    ['GET /api/admin/plantillas', '', r => r.get('/api/admin/plantillas')],
    ['POST /api/admin/plantillas', '', r => r.post('/api/admin/plantillas', { data: { name: 'x', body: 'x' } })],
    ['PUT /api/admin/plantillas', '', r => r.put('/api/admin/plantillas', { data: { id: ID } })],
    ['DELETE /api/admin/plantillas', '', r => r.delete(`/api/admin/plantillas?id=${ID}`)],
    ['GET /api/admin/stats', '', r => r.get('/api/admin/stats')],
    ['PUT /api/popup', '', r => r.put('/api/popup', { data: { enabled: true, image: '/x.png' } })],
    ['PUT /api/shipping-rates', '', r => r.put('/api/shipping-rates', { data: {} })],
    ['GET /api/abandonos', '', r => r.get('/api/abandonos')],
    ['DELETE /api/abandonos', '', r => r.delete(`/api/abandonos?id=${ID}`)],
    ['GET /api/admin/configuracion', '', r => r.get('/api/admin/configuracion')],
    ['PUT /api/admin/configuracion', '', r => r.put('/api/admin/configuracion', { data: { whatsapp: '1' } })],
    ['GET /api/orders (listado)', '', r => r.get('/api/orders')],
    ['PUT /api/orders', '', r => r.put('/api/orders', { data: { orderId: 'TEST-PENDIENTE', status: 'CONFIRMADO' } })],
    ['DELETE /api/orders', '', r => r.delete('/api/orders?orderId=TEST-PENDIENTE')],
    ['POST /api/admin/orders/send-email', '', r => r.post('/api/admin/orders/send-email', { data: { orderIds: ['TEST-PAGADO'] } })],
    ['GET /api/admin/usuarios', '', r => r.get('/api/admin/usuarios')],
    ['POST /api/admin/cleanup-pending', '', r => r.post('/api/admin/cleanup-pending')],
    ['POST /api/admin/sync-bold', '', r => r.post('/api/admin/sync-bold')],
  ];
  for (const [label, , call] of calls) {
    test(label, async ({ request }) => {
      expect((await call(request)).status()).toBe(401);
    });
  }

  test('nada se modificó por los intentos anónimos', async () => {
    const o = await getOrder('TEST-PENDIENTE');
    expect(o).toMatchObject({ status: 'PAGO PENDIENTE', deleted: false });
    expect(await withDb(db => db.collection('categories').countDocuments({ slug: 'test-x' }))).toBe(0);
  });
});

test.describe('N · lo público de la tienda sigue abierto', () => {
  test.beforeAll(() => reseed());
  test.use({ storageState: { cookies: [], origins: [] } });

  test('lecturas públicas: categorías, popup, tarifas y productos', async ({ request }) => {
    for (const url of ['/api/categorias', '/api/popup', '/api/shipping-rates', '/api/productos']) {
      expect((await request.get(url)).status(), url).toBe(200);
    }
  });

  test('POST /api/abandonos (la tienda guarda carritos) funciona sin sesión', async ({ request }) => {
    const r = await request.post('/api/abandonos', {
      data: { sessionId: 'test-sess-1', name: 'TEST Abandono', email: 'abandono@example.invalid', phone: '3000000000', items: [], total: 1000 },
    });
    expect(r.status()).toBe(200);
    expect(await withDb(db => db.collection('abandonos').countDocuments({ sessionId: 'test-sess-1' }))).toBe(1);
    await withDb(db => db.collection('abandonos').deleteMany({ sessionId: 'test-sess-1' }));
  });

  test('POST /api/orders (checkout) crea pedidos sin sesión', async ({ request }) => {
    const r = await request.post('/api/orders', {
      data: {
        items: [{ product: { id: ID, name: 'TEST Gorra', category: 'test', price: 30000 }, quantity: 1 }],
        totalPrice: 40000, shippingPrice: 10000, paymentMethod: 'WHATSAPP',
        shippingDetails: { name: 'TEST Anonimo', address: 'Calle 1', phone: '3000000077' },
      },
    });
    expect(r.status()).toBe(201);
    await withDb(db => db.collection('orders').deleteMany({ 'shippingDetails.name': 'TEST Anonimo' }));
  });

  test('consulta de un pedido por su número: vista pública sin datos internos ni contacto completo', async ({ request }) => {
    const r = await request.get('/api/orders?orderId=TEST-PAGADO');
    expect(r.status()).toBe(200);
    const o = await r.json();
    expect(o.orderId).toBe('TEST-PAGADO');
    expect(o.shippingDetails.phone).toBe('******0004'); // 3000000004
    expect(o.shippingDetails.email).toMatch(/^te\*\*\*@/);
    for (const k of ['_id', 'transactionDetails', 'stockDecremented', 'notes']) expect(o, k).not.toHaveProperty(k);
    expect(JSON.stringify(o)).not.toContain('purchaseCost');
  });

  test('pedido inexistente → 404', async ({ request }) => {
    expect((await request.get('/api/orders?orderId=NO-EXISTE')).status()).toBe(404);
  });

  test('el admin sí ve el pedido completo y el listado', async ({ playwright, baseURL }) => {
    // contexto con la sesión por defecto (admin)
    const admin = await playwright.request.newContext({ baseURL, storageState: 'e2e/.auth/admin.json' });
    const full = await (await admin.get('/api/orders?orderId=TEST-PAGADO')).json();
    expect(full.shippingDetails.phone).toBe('3000000004');
    expect(full).toHaveProperty('_id');
    const list = await admin.get('/api/orders');
    expect(list.status()).toBe(200);
    expect((await list.json()).length).toBeGreaterThan(10);
    await admin.dispose();
  });
});

test.describe('N · el estado del pago solo lo cambia Bold, no la URL', () => {
  test.beforeEach(() => reseed());
  test.use({ storageState: { cookies: [], origins: [] } });

  test('forjar ?bold-tx-status=approved en un pedido sin pago NO lo confirma', async ({ request }) => {
    // El Bold simulado responde 404 para TEST-PENDIENTE: no hay pago.
    const r = await request.get('/api/orders?orderId=TEST-PENDIENTE&bold-tx-status=approved');
    expect(r.status()).toBe(200);
    expect((await r.json()).status).toBe('PAGO PENDIENTE');
    expect((await getOrder('TEST-PENDIENTE'))!.status).toBe('PAGO PENDIENTE');
  });

  test('forjar "approved" en un pedido que Bold rechazó lo deja cancelado, no confirmado', async ({ request }) => {
    const r = await request.get('/api/orders?orderId=TEST-BOLD-RECHAZO&bold-tx-status=approved');
    expect((await r.json()).status).toBe('CANCELADO');
    expect((await getOrder('TEST-BOLD-RECHAZO'))!.status).toBe('CANCELADO');
  });

  test('con pago verificado por Bold se confirma una sola vez (paymentId, stock, sin duplicados)', async ({ request }) => {
    const first = await request.get('/api/orders?orderId=TEST-BOLD-SYNC&bold-tx-status=approved');
    expect((await first.json()).status).toBe('CONFIRMADO');
    const o1 = await getOrder('TEST-BOLD-SYNC');
    expect(o1).toMatchObject({ status: 'CONFIRMADO', stockDecremented: true });
    expect(o1!.transactionDetails.paymentId).toBe('FAKE-TX-APPROVED');
    const t1 = +o1!.updatedAt;
    await request.get('/api/orders?orderId=TEST-BOLD-SYNC&bold-tx-status=approved');
    expect(+(await getOrder('TEST-BOLD-SYNC'))!.updatedAt).toBe(t1); // segunda visita: no vuelve a escribir
  });

  test('sin el parámetro de Bold, consultar no consulta ni cambia nada', async ({ request }) => {
    await request.get('/api/orders?orderId=TEST-BOLD-SYNC');
    expect((await getOrder('TEST-BOLD-SYNC'))!.status).toBe('PAGO PENDIENTE');
  });

  test('un pedido que no está en PAGO PENDIENTE ignora el parámetro', async ({ request }) => {
    await request.get('/api/orders?orderId=TEST-CANCELADO&bold-tx-status=approved');
    expect((await getOrder('TEST-CANCELADO'))!.status).toBe('CANCELADO');
  });
});

test.describe('N · el administrador sigue pudiendo gestionar todo', () => {
  test.beforeEach(() => reseed());

  test('pedidos: cambiar estado y mover a papelera', async ({ request }) => {
    expect((await request.put('/api/orders', { data: { orderId: 'TEST-NUEVO-B', notes: 'ok' } })).status()).toBe(200);
    expect((await request.delete('/api/orders?orderId=TEST-NUEVO-B')).status()).toBe(200);
    expect((await getOrder('TEST-NUEVO-B'))!.deleted).toBe(true);
  });

  test('categorías: crear, editar y borrar', async ({ request }) => {
    const c = await request.post('/api/categorias', { data: { name: 'TEST Seg', slug: 'test-seg', order: 9990 } });
    expect(c.status()).toBe(201);
    const { id } = await c.json();
    expect((await request.put(`/api/categorias/${id}`, { data: { name: 'TEST Seg 2', slug: 'test-seg', order: 9990 } })).status()).toBe(200);
    expect((await request.delete(`/api/categorias/${id}`)).status()).toBe(200);
  });

  test('popup y tarifas: guardar y restaurar', async ({ request }) => {
    const popup = await (await request.get('/api/popup')).json();
    expect((await request.put('/api/popup', { data: { enabled: !popup.enabled, image: popup.image } })).status()).toBe(200);
    expect((await (await request.get('/api/popup')).json()).enabled).toBe(!popup.enabled);
    await request.put('/api/popup', { data: popup });

    const rates = await (await request.get('/api/shipping-rates')).json();
    expect((await request.put('/api/shipping-rates', { data: rates })).status()).toBe(200);
  });

  test('estadísticas, plantillas, abandonos, configuración y envío de correo responden con sesión', async ({ request }) => {
    for (const url of ['/api/admin/stats', '/api/admin/plantillas', '/api/abandonos', '/api/admin/configuracion']) {
      expect((await request.get(url)).status(), url).toBe(200);
    }
    const mail = await request.post('/api/admin/orders/send-email', { data: { orderIds: ['TEST-PAGADO'] } });
    expect(mail.status()).toBeLessThan(500);
  });

  test('el editor gestiona pedidos y categorías, pero no la configuración', async ({ playwright, baseURL }) => {
    const token = signSession({ userId: 'e2e-editor', email: 'editor@example.invalid', role: 'editor' });
    const editor = await playwright.request.newContext({
      baseURL,
      storageState: { cookies: [{ name: 'admin_session', value: token, domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax', expires: -1 }], origins: [] },
    });
    expect((await editor.put('/api/orders', { data: { orderId: 'TEST-NUEVO-A', notes: 'editor' } })).status()).toBe(200);
    expect((await editor.get('/api/admin/stats')).status()).toBe(200);
    expect((await editor.get('/api/admin/plantillas')).status()).toBe(200);
    expect((await editor.get('/api/admin/configuracion')).status()).toBe(403);
    await editor.dispose();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Guardia estática: si alguien añade un endpoint sin autenticación, esta prueba falla.
test.describe('N1 · guardia: cada método de /api exige sesión salvo los públicos autorizados', () => {
  // [archivo relativo a app/api, método] que son públicos a propósito
  const PUBLICO = new Set([
    'admin/login/route.ts POST',        // inicia sesión
    'admin/logout/route.ts POST',       // cierra sesión
    'analytics/event/route.ts POST',    // eventos de la tienda
    'abandonos/route.ts POST',          // la tienda guarda carritos
    'categorias/route.ts GET',          // catálogo
    'popup/route.ts GET',               // popup de la tienda
    'shipping-rates/route.ts GET',      // checkout
    'productos/route.ts GET',           // catálogo (filtra internos si no hay sesión)
    'productos/[id]/route.ts GET',      // ficha (filtra internos si no hay sesión)
    'orders/route.ts POST',             // checkout
    'checkout/bold/signature/route.ts POST', // firma del botón de pago
    'checkout/bold/webhook/route.ts POST',   // Bold: se autentica con su firma HMAC
  ]);

  function routes(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
      e.isDirectory() ? routes(path.join(dir, e.name)) : e.name === 'route.ts' ? [path.join(dir, e.name)] : []
    );
  }

  test('todos los métodos están protegidos o en la lista de públicos', () => {
    const root = 'app/api';
    const unguarded: string[] = [];
    for (const file of routes(root)) {
      const src = fs.readFileSync(file, 'utf8');
      const rel = path.relative(root, file);
      const parts = src.split(/(?=export async function [A-Z]+\()/);
      for (const part of parts) {
        const m = part.match(/^export async function ([A-Z]+)\(/);
        if (!m) continue;
        const guarded = /requireAdmin|requireAdminRole|checkAuth|CRON_SECRET/.test(part);
        if (!guarded && !PUBLICO.has(`${rel} ${m[1]}`)) unguarded.push(`${rel} ${m[1]}`);
      }
    }
    expect(unguarded, `Métodos sin autenticación y sin permiso de ser públicos:\n${unguarded.join('\n')}`).toEqual([]);
  });

  test('la lista de públicos no tiene entradas obsoletas', () => {
    for (const entry of PUBLICO) {
      const [rel, method] = entry.split(' ');
      const file = path.join('app/api', rel);
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.readFileSync(file, 'utf8')).toContain(`export async function ${method}(`);
    }
  });
});
