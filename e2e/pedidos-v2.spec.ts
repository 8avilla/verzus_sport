import { test, expect, Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { getOrder, getStockProduct, reseed, withDb } from './helpers';

const URL_V2 = '/admin/pedidos/v2';

// ───────────────────────── utilidades ─────────────────────────
async function open(page: Page) {
  await page.goto(URL_V2);
  await expect(page.getByRole('heading', { name: 'Gestor de Pedidos' })).toBeVisible();
  await expect(page.getByTestId('order-card').first()).toBeVisible();
}
const card = (page: Page, id: string) => page.locator(`[data-testid="order-card"][data-order-id="${id}"]`);
const drawer = (page: Page) => page.getByTestId('order-drawer');
const cardCount = (page: Page) => page.getByTestId('order-card').count();
async function showAll(page: Page) {
  await page.getByRole('button', { name: 'Ver todos' }).click();
}
async function openDrawer(page: Page, id: string) {
  await card(page, id).getByRole('button', { name: 'Gestionar' }).click();
  await expect(drawer(page)).toBeVisible();
}
async function save(page: Page) {
  await drawer(page).getByRole('button', { name: 'Guardar Cambios' }).click();
  await expect(drawer(page)).toBeHidden();
}
const toast = (page: Page, text: string | RegExp) => page.locator('.swal2-toast', { hasText: text });
/** YYYY-MM-DD en hora de Bogotá, hace n días. */
function dayStr(daysAgo: number) {
  const d = new Date(Date.now() - daysAgo * 864e5);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(d);
}

// ═════════════════════════ B1 · carga y acceso ═════════════════════════
test.describe('B1 · carga y acceso', () => {
  test.beforeAll(() => reseed());

  test.describe('sin sesión', () => {
    test.use({ storageState: { cookies: [], origins: [] } });
    test('redirige a /admin/login', async ({ page }) => {
      await page.goto(URL_V2);
      await expect(page).toHaveURL(/\/admin\/login/);
    });
  });

  test('carga sin errores de consola ni de página', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    const warnings: string[] = [];
    page.on('console', m => {
      if (m.type() === 'error') errors.push(`console: ${m.text()}`);
      if (m.type() === 'warning') warnings.push(m.text());
    });
    const t0 = Date.now();
    await open(page);
    test.info().annotations.push({ type: 'tiempo de carga (dev)', description: `${Date.now() - t0} ms` });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(warnings.filter(w => /has either width or height modified/.test(w)), warnings.join('\n')).toEqual([]);
  });

  test('título, métricas y filtro inicial (Pagado + En preparación)', async ({ page }) => {
    await open(page);
    await expect(page.getByText('Gestión completa de pedidos')).toBeVisible();
    for (const id of ['TEST-PAGADO', 'TEST-PREP', 'TEST-INCOMPLETO']) await expect(card(page, id)).toBeVisible();
    for (const id of ['TEST-NUEVO-A', 'TEST-PENDIENTE', 'TEST-ENVIADO', 'TEST-ENTREGADO', 'TEST-CANCELADO'])
      await expect(card(page, id)).toHaveCount(0);

    // La métrica "Pagados" debe igualar el número de tarjetas visibles (el filtro inicial son esos 2 estados)
    const shown = await cardCount(page);
    const metric = page.locator('div.border.rounded-xl', { hasText: 'Pagados' }).first();
    await expect(metric.locator('p.text-3xl')).toHaveText(String(shown));
    await expect(page.locator('span.rounded-full', { hasText: new RegExp(`^${shown}$`) }).first()).toBeVisible();
  });
});

// ═════════════════════════ B2 · filtros y búsqueda ═════════════════════════
test.describe('B2 · filtros y búsqueda', () => {
  test.beforeAll(() => reseed());
  test.beforeEach(async ({ page }) => open(page));

  test('chips de estado: activar, desactivar y "Ver todos"', async ({ page }) => {
    await page.getByRole('button', { name: /^Nuevo/ }).click();
    await expect(card(page, 'TEST-NUEVO-A')).toBeVisible();
    await page.getByRole('button', { name: /^Nuevo/ }).click();
    await expect(card(page, 'TEST-NUEVO-A')).toHaveCount(0);

    await page.getByRole('button', { name: /^Enviado/ }).click();
    await expect(card(page, 'TEST-ENVIADO')).toBeVisible();

    await showAll(page);
    for (const id of ['TEST-NUEVO-A', 'TEST-PENDIENTE', 'TEST-PAGADO', 'TEST-ENVIADO', 'TEST-ENTREGADO', 'TEST-CANCELADO'])
      await expect(card(page, id)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver todos' })).toHaveCount(0);
  });

  test('búsqueda por ID, nombre, teléfono, ciudad y producto (sin distinguir mayúsculas)', async ({ page }) => {
    await showAll(page);
    const search = page.getByPlaceholder('Buscar por ID, cliente, ciudad o producto...');
    const only = async (q: string, id: string) => {
      await search.fill(q);
      await expect(card(page, id)).toBeVisible();
      await expect(page.getByTestId('order-card')).toHaveCount(1);
    };
    await only('TEST-ENVIADO', 'TEST-ENVIADO');
    await only('test-enviado', 'TEST-ENVIADO');
    await only('Cliente Preparación', 'TEST-PREP');
    await only('3000000003', 'TEST-PENDIENTE');
    // la copia tiene pedidos reales de esa ciudad: basta con que aparezca el de prueba (sin distinguir mayúsculas)
    await search.fill('cartagena');
    await expect(card(page, 'TEST-PREP')).toBeVisible();

    await search.fill('TEST Gorra');
    await expect(card(page, 'TEST-PAGADO')).toBeVisible();
    await expect(card(page, 'TEST-ENVIADO')).toBeVisible();
    await expect(card(page, 'TEST-NUEVO-A')).toHaveCount(0); // ese pedido es de otro producto
  });

  test('sin resultados muestra el estado vacío', async ({ page }) => {
    await page.getByPlaceholder('Buscar por ID, cliente, ciudad o producto...').fill('zzz-no-existe-zzz');
    await expect(page.getByText('Sin pedidos con los filtros aplicados')).toBeVisible();
    await expect(page.getByTestId('order-card')).toHaveCount(0);
  });

  test('rango de fechas (desde, hasta, ambos) y botón Limpiar', async ({ page }) => {
    await showAll(page);
    const from = page.locator('input[type="date"]').nth(0);
    const to = page.locator('input[type="date"]').nth(1);

    await from.fill(dayStr(5));
    await to.fill(dayStr(3));
    await expect(card(page, 'TEST-ENVIADO')).toBeVisible(); // hace 4 días
    await expect(card(page, 'TEST-PAGADO')).toHaveCount(0); // hace 1 día
    await expect(card(page, 'TEST-CANCELADO')).toHaveCount(0); // hace 40 días

    await to.fill('');
    await expect(card(page, 'TEST-PAGADO')).toBeVisible(); // solo "desde"
    await expect(card(page, 'TEST-CANCELADO')).toHaveCount(0);

    await from.fill('');
    await to.fill(dayStr(20));
    await expect(card(page, 'TEST-CANCELADO')).toBeVisible(); // solo "hasta"
    await expect(card(page, 'TEST-PAGADO')).toHaveCount(0);

    await page.getByRole('button', { name: 'Limpiar' }).click();
    await expect(card(page, 'TEST-PAGADO')).toBeVisible();
    await expect(card(page, 'TEST-CANCELADO')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Limpiar' })).toHaveCount(0);
  });

  test('combinación estado + búsqueda + fecha', async ({ page }) => {
    await page.getByRole('button', { name: /^Enviado/ }).click();
    await page.getByPlaceholder('Buscar por ID, cliente, ciudad o producto...').fill('pereira');
    await page.locator('input[type="date"]').nth(0).fill(dayStr(6));
    await expect(card(page, 'TEST-ENVIADO')).toBeVisible();
    await page.locator('input[type="date"]').nth(0).fill(dayStr(2)); // excluye el de hace 4 días
    await expect(card(page, 'TEST-ENVIADO')).toHaveCount(0);
  });

  test('el contador coincide con las tarjetas y el orden es del más nuevo al más viejo', async ({ page }) => {
    await showAll(page);
    const n = await cardCount(page);
    await expect(page.locator('span.rounded-full.font-bold', { hasText: new RegExp(`^${n}$`) }).first()).toBeVisible();

    const ids = await page.getByTestId('order-card').evaluateAll(els => els.map(e => e.getAttribute('data-order-id')!));
    const testIds = ids.filter(i => i.startsWith('TEST-'));
    expect(testIds).toEqual([
      'TEST-NUEVO-A', 'TEST-NUEVO-B', 'TEST-PENDIENTE', 'TEST-INCOMPLETO',
      'TEST-BOLD-WEBHOOK', 'TEST-BOLD-RECHAZO', 'TEST-BOLD-SYNC', 'TEST-PAGADO',
      'TEST-PREP', 'TEST-ENVIADO', 'TEST-ENTREGADO', 'TEST-CANCELADO',
    ]);
  });
});

// ═════════════════════════ B3 · tarjeta ═════════════════════════
test.describe('B3 · tarjeta de pedido', () => {
  test.beforeAll(() => reseed());
  test.beforeEach(async ({ page }) => open(page));

  test('muestra los datos del pedido', async ({ page }) => {
    const c = card(page, 'TEST-PAGADO');
    await expect(c).toContainText('Cliente Pagado');
    await expect(c).toContainText('Bogotá');
    await expect(c).toContainText('Cundinamarca');
    await expect(c).toContainText('3000000004');
    await expect(c).toContainText(process.env.LIVE_EMAIL_TO || 'test@example.invalid');
    await expect(c).toContainText('3× TEST Gorra');
    await expect(c).toContainText('Rojo');
    await expect(c).toContainText('pedido pagado de prueba');
    await expect(c).toContainText(/\$130[.,]000/);
    await expect(c).toContainText('Pagado');
    await expect(c.getByRole('button', { name: 'Gestionar' })).toBeVisible();
  });

  test('pedido con datos incompletos no rompe la lista', async ({ page }) => {
    const c = card(page, 'TEST-INCOMPLETO');
    await expect(c).toBeVisible();
    await expect(c).toContainText('Sin datos');
    await openDrawer(page, 'TEST-INCOMPLETO');
    await expect(drawer(page)).toContainText('Artículos (0)');
  });
});

// ═════════════════════════ B4 · drawer ═════════════════════════
test.describe('B4 · drawer de gestión', () => {
  test.beforeAll(() => reseed());
  test.beforeEach(async ({ page }) => open(page));

  test('se precargan los datos y el total', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    const d = drawer(page);
    await expect(d).toContainText('Gestionar Pedido');
    await expect(d).toContainText('TEST-PAGADO');
    await expect(d.getByTestId('edit-name')).toHaveValue('Cliente Pagado');
    await expect(d.getByTestId('edit-phone')).toHaveValue('3000000004');
    await expect(d.getByTestId('edit-city')).toHaveValue('Bogotá');
    await expect(d.getByTestId('edit-notes')).toHaveValue('pedido pagado de prueba');
    await expect(d.getByTestId('edit-status')).toHaveValue('CONFIRMADO');
    await expect(d.getByTestId('edit-payment')).toHaveValue('Efectivo');
    await expect(d).toContainText('Artículos (2)');
    await expect(d).toContainText(/\$130[.,]000/); // 3×30.000 + 1×30.000 + 10.000 de envío
    await expect(d.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', /wa\.me\/573000000004/);
  });

  test('el selector de estado ofrece los 7 estados con etiquetas distintas y refleja el actual', async ({ page }) => {
    await showAll(page);
    await openDrawer(page, 'TEST-NUEVO-A');
    const sel = drawer(page).getByTestId('edit-status');
    await expect(sel).toHaveValue('NUEVO PEDIDO');
    const labels = await sel.locator('option').allTextContents();
    expect(labels).toEqual(['Nuevo', 'Pago pendiente', 'Pagado', 'En preparación', 'Enviado', 'Entregado', 'Cancelado']);
    await page.keyboard.press('Escape');

    await openDrawer(page, 'TEST-PENDIENTE');
    await expect(drawer(page).getByTestId('edit-status')).toHaveValue('PAGO PENDIENTE');
  });

  test('se cierra con ✕, con el fondo y con Escape', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    await drawer(page).getByRole('button', { name: 'Cerrar' }).click();
    await expect(drawer(page)).toBeHidden();

    await openDrawer(page, 'TEST-PAGADO');
    await page.getByTestId('drawer-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(drawer(page)).toBeHidden();

    await openDrawer(page, 'TEST-PAGADO');
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toBeHidden();
  });

  test('el estado ENVIADO muestra transportadora y guía, con datos precargados', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    await expect(drawer(page).getByTestId('edit-tracking')).toHaveCount(0);
    await drawer(page).getByTestId('edit-status').selectOption('ENVIADO');
    await expect(drawer(page).getByTestId('edit-tracking')).toBeVisible();
    await expect(drawer(page).getByTestId('edit-carrier')).toBeVisible();
    await page.keyboard.press('Escape');

    await showAll(page); // TEST-ENVIADO no está en el filtro inicial
    await openDrawer(page, 'TEST-ENVIADO');
    await expect(drawer(page).getByTestId('edit-tracking')).toHaveValue('GUIA123');
    await expect(drawer(page).getByTestId('edit-carrier')).toHaveValue('Servientrega');
  });
});

// ═════════════════════════ B5 · guardar ═════════════════════════
test.describe('B5 · guardar cambios', () => {
  test.beforeEach(async ({ page }) => {
    reseed();
    await open(page);
  });

  test('edita datos, notas y método de pago; persiste tras recargar', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    const d = drawer(page);
    await d.getByTestId('edit-name').fill('Nombre Editado');
    await d.getByTestId('edit-phone').fill('3111111111');
    await d.getByTestId('edit-city').fill('Tunja');
    await d.getByTestId('edit-address').fill('Carrera 9 # 9-9');
    await d.getByTestId('edit-notes').fill('nota editada por e2e');
    await d.getByTestId('edit-payment').selectOption('Nequi');
    await save(page);

    await expect(card(page, 'TEST-PAGADO')).toContainText('Nombre Editado');
    await expect(card(page, 'TEST-PAGADO')).toContainText('nota editada por e2e');

    const o = await getOrder('TEST-PAGADO');
    expect(o?.shippingDetails).toMatchObject({ name: 'Nombre Editado', phone: '3111111111', city: 'Tunja', address: 'Carrera 9 # 9-9' });
    expect(o?.notes).toBe('nota editada por e2e');
    expect(o?.paymentMethod).toBe('Nequi');
    expect(o?.totalPrice).toBe(130000); // el total no cambia al editar solo datos

    await page.reload();
    await expect(card(page, 'TEST-PAGADO')).toContainText('Nombre Editado');
  });

  test('pasar a ENVIADO guarda transportadora y guía', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    await drawer(page).getByTestId('edit-status').selectOption('ENVIADO');
    await drawer(page).getByTestId('edit-carrier').selectOption('Coordinadora');
    await drawer(page).getByTestId('edit-tracking').fill('ABC999');
    await save(page);

    const o = await getOrder('TEST-PAGADO');
    expect(o).toMatchObject({ status: 'ENVIADO', carrier: 'Coordinadora', trackingNumber: 'ABC999' });
    await expect(card(page, 'TEST-PAGADO')).toHaveCount(0); // sale del filtro inicial (Pagado/En preparación)
  });

  test('guardar un pedido NUEVO sin tocar el estado no lo cambia', async ({ page }) => {
    await showAll(page);
    await openDrawer(page, 'TEST-NUEVO-A');
    await drawer(page).getByTestId('edit-notes').fill('solo nota');
    await save(page);
    const o = await getOrder('TEST-NUEVO-A');
    expect(o?.status).toBe('NUEVO PEDIDO');
    expect(o?.notes).toBe('solo nota');
  });

  test('pasar a CONFIRMADO descuenta stock una sola vez y marca agotado al llegar a 0', async ({ page }) => {
    expect((await getStockProduct())?.stock).toBe(2);
    await showAll(page);

    await openDrawer(page, 'TEST-NUEVO-A');
    await drawer(page).getByTestId('edit-status').selectOption('CONFIRMADO');
    await save(page);
    expect((await getStockProduct())?.stock).toBe(1);
    expect((await getOrder('TEST-NUEVO-A'))?.stockDecremented).toBe(true);

    // ida y vuelta a CONFIRMADO: no vuelve a descontar
    await openDrawer(page, 'TEST-NUEVO-A');
    await drawer(page).getByTestId('edit-status').selectOption('ENVIADO');
    await save(page);
    await openDrawer(page, 'TEST-NUEVO-A');
    await drawer(page).getByTestId('edit-status').selectOption('CONFIRMADO');
    await save(page);
    expect((await getStockProduct())?.stock).toBe(1);

    // segundo pedido: stock a 0 y producto agotado
    await openDrawer(page, 'TEST-NUEVO-B');
    await drawer(page).getByTestId('edit-status').selectOption('CONFIRMADO');
    await save(page);
    const p = await getStockProduct();
    expect(p?.stock).toBe(0);
    expect(p?.soldOut).toBe(true);
  });

  test('el pedido pasa por todos los estados disponibles en el selector', async ({ page }) => {
    await showAll(page);
    for (const status of ['EN PREPARACIÓN', 'ENVIADO', 'ENTREGADO', 'CANCELADO', 'PAGO PENDIENTE', 'NUEVO PEDIDO', 'CONFIRMADO']) {
      await openDrawer(page, 'TEST-PAGADO');
      await drawer(page).getByTestId('edit-status').selectOption(status);
      if (status === 'ENVIADO') await drawer(page).getByTestId('edit-tracking').fill('G1');
      await save(page);
      expect((await getOrder('TEST-PAGADO'))?.status).toBe(status);
    }
  });

  test('si la API falla muestra error y el drawer sigue abierto', async ({ page }) => {
    await page.route('**/api/orders', route => (route.request().method() === 'PUT' ? route.abort() : route.continue()));
    await openDrawer(page, 'TEST-PAGADO');
    await drawer(page).getByTestId('edit-notes').fill('no debe guardarse');
    await drawer(page).getByRole('button', { name: 'Guardar Cambios' }).click();
    await expect(toast(page, 'Error al guardar los cambios')).toBeVisible();
    await expect(drawer(page)).toBeVisible();
    expect((await getOrder('TEST-PAGADO'))?.notes).toBe('pedido pagado de prueba');
  });
});

// ═════════════════════════ B6 · correos ═════════════════════════
test.describe('B6 · correos', () => {
  test.beforeAll(() => reseed());
  test.beforeEach(async ({ page }) => open(page));

  test('envía la petición correcta y muestra el resultado', async ({ page }) => {
    let body: unknown;
    await page.route('**/api/admin/orders/send-email', async route => {
      body = route.request().postDataJSON();
      await route.fulfill({ json: { sent: 1, failed: 0 } });
    });
    await openDrawer(page, 'TEST-PAGADO');
    await drawer(page).getByRole('button', { name: 'Enviar correo al cliente' }).click();
    await expect(toast(page, 'Correos enviados: 1. Fallidos: 0.')).toBeVisible();
    expect(body).toEqual({ orderIds: ['TEST-PAGADO'] });
  });

  test('error del servidor y error de red se muestran sin romper la UI', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    await page.route('**/api/admin/orders/send-email', route => route.fulfill({ status: 500, json: { error: 'fallo simulado' } }));
    await drawer(page).getByRole('button', { name: 'Enviar correo al cliente' }).click();
    await expect(toast(page, 'fallo simulado')).toBeVisible();

    await page.unroute('**/api/admin/orders/send-email');
    await page.route('**/api/admin/orders/send-email', route => route.abort());
    await drawer(page).getByRole('button', { name: 'Enviar correo al cliente' }).click();
    await expect(toast(page, 'Error de conexión al enviar correos.')).toBeVisible();
    await expect(drawer(page).getByRole('button', { name: 'Enviar correo al cliente' })).toBeEnabled();
  });

  test('endpoint real: estado sin plantilla no envía correo (sin llamar a Mailgun)', async ({ request }) => {
    const res = await request.post('/api/admin/orders/send-email', { data: { orderIds: ['TEST-NUEVO-A'] } });
    const json = await res.json();
    expect(res.ok(), JSON.stringify(json)).toBeTruthy();
    expect(json.sent).toBe(0);
  });
});

// ═════════════════════════ B7 · papelera ═════════════════════════
test.describe('B7 · mover a papelera', () => {
  test.beforeEach(async ({ page }) => {
    reseed();
    await open(page);
  });

  test('cancelar no elimina; confirmar mueve a la papelera', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    const d = drawer(page);

    // 1) cancelar en el paso inline
    await d.getByRole('button', { name: 'Mover a papelera' }).click();
    await expect(d.getByText('El pedido se moverá a la papelera.')).toBeVisible();
    await d.getByRole('button', { name: 'Cancelar' }).last().click();
    await expect(d.getByText('El pedido se moverá a la papelera.')).toHaveCount(0);

    // 2) cancelar en el diálogo de SweetAlert
    await d.getByRole('button', { name: 'Mover a papelera' }).click();
    await d.getByRole('button', { name: 'Sí, papelera' }).click();
    await page.locator('.swal2-popup').getByRole('button', { name: 'Cancelar' }).click();
    await expect(card(page, 'TEST-PAGADO')).toBeVisible();
    expect((await getOrder('TEST-PAGADO'))?.deleted).not.toBe(true);

    // 3) confirmar
    await d.getByRole('button', { name: 'Sí, papelera' }).click();
    await page.locator('.swal2-popup').getByRole('button', { name: 'Sí, mover' }).click();
    await expect(drawer(page)).toBeHidden();
    await expect(card(page, 'TEST-PAGADO')).toHaveCount(0);
    expect((await getOrder('TEST-PAGADO'))?.deleted).toBe(true);

    await page.reload();
    await expect(card(page, 'TEST-PAGADO')).toHaveCount(0);
  });

  test('el pedido eliminado aparece en la papelera de la lista clásica', async ({ page }) => {
    await openDrawer(page, 'TEST-PAGADO');
    await drawer(page).getByRole('button', { name: 'Mover a papelera' }).click();
    await drawer(page).getByRole('button', { name: 'Sí, papelera' }).click();
    await page.locator('.swal2-popup').getByRole('button', { name: 'Sí, mover' }).click();
    await expect(card(page, 'TEST-PAGADO')).toHaveCount(0);

    const deleted = await withDb(db => db.collection('orders').countDocuments({ orderId: 'TEST-PAGADO', deleted: true }));
    expect(deleted).toBe(1);
  });
});

// ═════════════════════════ B8 · actualizar (sync Bold + recarga) ═════════════════════════
test.describe('B8 · actualizar', () => {
  test.beforeEach(async ({ page }) => {
    reseed();
    await open(page);
  });

  test('con el Bold simulado recarga, sincroniza y muestra la hora', async ({ page }) => {
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.getByText(/^actualizado \d/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
  });

  test('Bold actualiza pedidos: muestra el aviso', async ({ page }) => {
    await page.route('**/api/admin/sync-bold', route => route.fulfill({ json: { synced: 3, updated: 2, results: [] } }));
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(toast(page, '2 pedido(s) actualizados desde Bold.')).toBeVisible();
  });

  test('un pedido en la papelera no reaparece tras actualizar', async ({ page }) => {
    await withDb(db => db.collection('orders').updateOne({ orderId: 'TEST-PAGADO' }, { $set: { deleted: true } }));
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.getByText(/^actualizado \d/)).toBeVisible();
    await expect(card(page, 'TEST-PAGADO')).toHaveCount(0);
  });

  test('refleja cambios hechos en la base y falla con elegancia si la API cae', async ({ page }) => {
    await withDb(db => db.collection('orders').updateOne({ orderId: 'TEST-PREP' }, { $set: { notes: 'cambio externo' } }));
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(card(page, 'TEST-PREP')).toContainText('cambio externo');

    await page.route('**/api/orders', route => (route.request().method() === 'GET' ? route.abort() : route.continue()));
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(toast(page, 'Error al actualizar los pedidos.')).toBeVisible();
    await expect(card(page, 'TEST-PREP')).toBeVisible(); // la lista previa queda intacta
  });
});

// ═════════════════════════ B9 · Excel ═════════════════════════
test.describe('B9 · exportar a Excel', () => {
  test.beforeAll(() => reseed());
  test.beforeEach(async ({ page }) => open(page));

  async function download(page: Page, button: string) {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
    const path = await dl.path();
    return { name: dl.suggestedFilename(), wb: XLSX.readFile(path!) };
  }

  test('Excel pedidos: archivo, filas = pedidos filtrados, tildes correctas', async ({ page }) => {
    const shown = await cardCount(page);
    const { name, wb } = await download(page, 'Excel pedidos');
    expect(name).toMatch(/^Pedidos_\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(wb.SheetNames).toEqual(['Pedidos']);
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Pedidos']);
    expect(rows.length).toBeGreaterThanOrEqual(shown); // una fila por pedido o por artículo
    const text = JSON.stringify(rows);
    expect(text).toContain('TEST-PAGADO');
    expect(text).toContain('Bogotá');
    expect(text).not.toContain('TEST-ENVIADO'); // filtrado fuera
  });

  test('Excel Empaque: hojas y cantidades por variante', async ({ page }) => {
    const { name, wb } = await download(page, 'Excel Empaque');
    expect(name).toMatch(/^Empaque_\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(wb.SheetNames).toEqual(['Resumen Empaque', 'Detalle Pedidos']);
    const summary = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Resumen Empaque']);
    const gorra = summary.filter(r => r['Producto'] === 'TEST Gorra');
    const qty = (v: string) => gorra.find(r => String(r['Variantes']).includes(v))?.['Cantidad Total'];
    expect(qty('Rojo')).toBe(3); // TEST-PAGADO
    expect(qty('Negro')).toBe(3); // TEST-PAGADO (1) + TEST-PREP (2)
  });

  test('sin pedidos filtrados avisa y no descarga', async ({ page }) => {
    await page.getByPlaceholder('Buscar por ID, cliente, ciudad o producto...').fill('zzz-no-existe-zzz');
    let downloaded = false;
    page.on('download', () => (downloaded = true));
    await page.getByRole('button', { name: 'Excel pedidos' }).click();
    await expect(toast(page, 'No hay pedidos para exportar con los filtros actuales.')).toBeVisible();
    await page.getByRole('button', { name: 'Excel Empaque' }).click();
    await expect(toast(page, /No hay pedidos para exportar/).first()).toBeVisible();
    expect(downloaded).toBe(false);
  });
});

// ═════════════════════════ B10 · imprimir guías ═════════════════════════
test.describe('B10 · imprimir guías', () => {
  test.beforeAll(() => reseed());
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __printed: string[] }).__printed = [];
      window.open = () =>
        ({
          document: {
            write: (h: string) => (window as unknown as { __printed: string[] }).__printed.push(h),
            close: () => {},
          },
          focus: () => {},
        }) as unknown as Window;
    });
    await open(page);
  });

  test('genera una guía por pedido filtrado', async ({ page }) => {
    const shown = await cardCount(page);
    await page.getByRole('button', { name: 'Imprimir guías' }).click();
    const html = await page.evaluate(() => (window as unknown as { __printed: string[] }).__printed.join(''));
    expect(html).toContain('window.print');
    expect(html).toContain('TEST-PAGADO');
    expect(html).toContain('Cliente Pagado');
    expect(html).toContain('3× TEST Gorra');
    expect(html).not.toContain('TEST-ENVIADO');
    expect((html.match(/TEST-PAGADO/g) ?? []).length).toBeGreaterThan(0);
    expect(shown).toBeGreaterThan(0);
  });

  test('sin pedidos avisa y no abre la ventana', async ({ page }) => {
    await page.getByPlaceholder('Buscar por ID, cliente, ciudad o producto...').fill('zzz-no-existe-zzz');
    await page.getByRole('button', { name: 'Imprimir guías' }).click();
    await expect(toast(page, 'No hay pedidos para imprimir con los filtros actuales.')).toBeVisible();
    const printed = await page.evaluate(() => (window as unknown as { __printed: string[] }).__printed.length);
    expect(printed).toBe(0);
  });
});

// ═════════════════════════ B11 · transversales ═════════════════════════
test.describe('B11 · responsive', () => {
  test.beforeAll(() => reseed());

  for (const [w, cols] of [[375, 1], [800, 2], [1400, 3]] as const) {
    test(`${w}px → ${cols} columna(s), sin scroll horizontal`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await open(page);
      const lefts = await page.getByTestId('order-card').evaluateAll(els => els.slice(0, 6).map(e => Math.round(e.getBoundingClientRect().left)));
      expect(new Set(lefts).size).toBe(cols);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }

  test('el drawer es usable en móvil (cabe en pantalla y se puede guardar)', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await open(page);
    await openDrawer(page, 'TEST-PAGADO');
    const box = await drawer(page).boundingBox();
    expect(box!.width).toBeLessThanOrEqual(375);
    await expect(drawer(page).getByRole('button', { name: 'Guardar Cambios' })).toBeInViewport();
  });
});
