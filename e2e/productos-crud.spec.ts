import { test, expect, Page, APIRequestContext } from '@playwright/test';
import fs from 'node:fs';
import { reseed, withDb, signSession } from './helpers';

// Plan: e2e/PLAN-crud-productos.md (C = crear, R = leer, U = actualizar, D = eliminar, X = transversal).
// Corre contra la COPIA de la base. Los casos marcados test.fixme son decisiones de producto pendientes o
// hallazgos aún sin corregir (ver el plan): quedan documentados y se activan al resolverlos.

const IMG = '/images/hero_colombia.jpg';
const IMG2 = '/images/portada.jpeg';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

// ───────────────────────── utilidades ─────────────────────────
const prod = (name: string) => withDb(db => db.collection('products').findOne({ name }));
const countProds = (filter: object = {}) => withDb(db => db.collection('products').countDocuments(filter));
const rows = (page: Page) => page.getByTestId('product-row');
const row = (page: Page, name: string) => page.locator(`[data-testid="product-row"][data-name="${name}"]`);
const body = (over: Record<string, unknown> = {}) => ({
  name: 'TEST CRUD', category: 'test-cat', price: 25000, description: 'desc', images: [IMG], variantGroups: [], active: true, ...over,
});
async function create(request: APIRequestContext, over: Record<string, unknown> = {}) {
  const res = await request.post('/api/productos', { data: body(over) });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).id as string;
}
async function openList(page: Page) {
  await page.goto('/admin/productos');
  await expect(rows(page).first()).toBeVisible();
}
async function openEdit(page: Page, name: string) {
  const p = await prod(name);
  await page.goto(`/admin/productos/${p!._id}`);
  await expect(page.getByTestId('pf-name')).toHaveValue(name);
  return String(p!._id);
}
async function openNew(page: Page) {
  await page.goto('/admin/productos/nuevo');
  await expect(page.getByTestId('pf-category').locator('option[value="test-cat"]')).toHaveCount(1);
}
const mockUpload = (page: Page, url = IMG) => page.route('**/api/upload', r => r.fulfill({ json: { url } }));
const submit = (page: Page) => page.getByTestId('pf-submit');
async function saved(page: Page) {
  await expect(page).toHaveURL(/\/admin\/productos$/);
}
async function anon(playwright: import('@playwright/test').PlaywrightWorkerArgs['playwright'], baseURL: string) {
  return playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
}
const snapshot = (p: Record<string, unknown>) => ({ id: String(p._id), name: p.name, category: p.category, price: p.price, images: p.images ?? [] });

// ═════════════════════════ C · CREAR ═════════════════════════
test.describe('C · crear', () => {
  test.beforeEach(() => reseed());

  test('C1.4 un producto nuevo (sin position) queda primero en admin y tienda', async ({ page, request }) => {
    const id = await create(request, { name: 'TEST CRUD Primero' });
    await openList(page);
    await expect(rows(page).first()).toHaveAttribute('data-product-id', id);
    await page.goto('/');
    const first = await page.locator('a[href^="/producto/"]').first().getAttribute('href');
    expect(first).toBe(`/producto/${id}`);
  });

  test('C1.6 ficha pública del producto nuevo: título, metadatos y JSON-LD', async ({ page, request }) => {
    const id = await create(request, { name: 'TEST CRUD Ficha', price: 31000, description: 'Una ficha de prueba' });
    const res = await page.goto(`/producto/${id}`);
    expect(res!.status()).toBe(200);
    await expect(page).toHaveTitle(/TEST CRUD Ficha/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /TEST CRUD Ficha/);
    const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(t => JSON.parse(t));
    const product = ld.find(x => x['@type'] === 'Product');
    expect(product.name).toBe('TEST CRUD Ficha');
    expect(product.offers.price).toBe(31000);
    expect(product.offers.availability).toBe('https://schema.org/InStock');
  });

  test('C2.2 el nombre se guarda sin espacios a los lados', async ({ request }) => {
    await create(request, { name: '   TEST CRUD Trim   ' });
    expect(await prod('TEST CRUD Trim')).not.toBeNull();
  });

  test('C2.3 nombre con tildes, emojis, comillas y HTML se guarda y se vuelve a mostrar igual', async ({ page, request }) => {
    const name = 'TEST CRUD ñandú 🎉 "comillas" \'simples\' <b>negrita</b>';
    await create(request, { name });
    await openList(page);
    await page.getByPlaceholder('Buscar productos por nombre...').fill('ñandú');
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('🎉');
    await openEdit(page, name);
  });

  test('C2.4 precios límite: notación científica OK; Infinity, NaN, vacío, null, lista y objeto → 400', async ({ request }) => {
    expect((await request.post('/api/productos', { data: body({ name: 'TEST CRUD P1', price: '1e3' }) })).status()).toBe(201);
    expect((await prod('TEST CRUD P1'))!.price).toBe(1000);
    for (const price of ['Infinity', 'NaN', '', null, [], {}, true]) {
      const r = await request.post('/api/productos', { data: body({ name: 'TEST CRUD PX', price }) });
      expect(r.status(), JSON.stringify(price)).toBe(400);
    }
    expect(await countProds({ name: 'TEST CRUD PX' })).toBe(0);
  });

  test('C2.5 costo mayor que el precio muestra margen negativo y se guarda', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await page.getByTestId('pf-name').fill('TEST CRUD Margen');
    await page.getByTestId('pf-category').selectOption('test-cat');
    await page.getByTestId('pf-price').fill('10000');
    await page.getByTestId('pf-cost').fill('15000');
    await expect(page.getByText(/Margen: -50%/)).toBeVisible();
    await page.getByTestId('pf-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
    await submit(page).click();
    await saved(page);
    expect(await prod('TEST CRUD Margen')).toMatchObject({ price: 10000, purchaseCost: 15000 });
  });

  test('C2.6 la descripción conserva los saltos de línea', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await page.getByTestId('pf-name').fill('TEST CRUD Saltos');
    await page.getByTestId('pf-category').selectOption('test-cat');
    await page.getByTestId('pf-price').fill('1000');
    await page.getByTestId('pf-description').fill('línea 1\nlínea 2\n\nlínea 4');
    await page.getByTestId('pf-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
    await submit(page).click();
    await saved(page);
    expect((await prod('TEST CRUD Saltos'))!.description).toBe('línea 1\nlínea 2\n\nlínea 4');
  });

  test('C2.8 hasta 50 imágenes se aceptan; elementos vacíos o largos se rechazan', async ({ request }) => {
    await create(request, { name: 'TEST CRUD 50img', images: Array.from({ length: 50 }, (_, i) => `/images/x${i}.png`) });
    expect((await prod('TEST CRUD 50img'))!.images).toHaveLength(50);
    expect((await request.post('/api/productos', { data: body({ name: 'TEST CRUD Img', images: [''] }) })).status()).toBe(400);
    expect((await request.post('/api/productos', { data: body({ name: 'TEST CRUD Img', images: ['x'.repeat(2001)] }) })).status()).toBe(400);
  });

  test('C2.9 variantes: 30 opciones, espacios recortados; opciones vacías → 400', async ({ request }) => {
    const options = Array.from({ length: 30 }, (_, i) => ` Op${i} `);
    await create(request, { name: 'TEST CRUD Var30', variantGroups: [{ name: ' Talla ', options }] });
    const g = (await prod('TEST CRUD Var30'))!.variantGroups[0];
    expect(g.name).toBe('Talla');
    expect(g.options).toHaveLength(30);
    expect(g.options[0]).toBe('Op0');
    expect((await request.post('/api/productos', { data: body({ name: 'TEST CRUD V', variantGroups: [{ name: 'Talla', options: ['', 'M'] }] }) })).status()).toBe(400);
    expect((await request.post('/api/productos', { data: body({ name: 'TEST CRUD V', variantGroups: [{ name: '', options: ['M'] }] }) })).status()).toBe(400);
  });

  test('C2.10 stock: decimal se trunca, grande se acepta, negativo → 400, ausente → null', async ({ request }) => {
    await create(request, { name: 'TEST CRUD S1', stockTracked: true, stock: 2.7 });
    expect((await prod('TEST CRUD S1'))!.stock).toBe(2);
    await create(request, { name: 'TEST CRUD S2', stockTracked: true, stock: 1_000_000_000 });
    expect((await prod('TEST CRUD S2'))!.stock).toBe(1_000_000_000);
    expect((await request.post('/api/productos', { data: body({ name: 'TEST CRUD S3', stock: -1 }) })).status()).toBe(400);
    await create(request, { name: 'TEST CRUD S4' });
    expect((await prod('TEST CRUD S4'))!.stock).toBeNull();
  });

  test('C2.12 cuerpos que no son un objeto → 400', async ({ request }) => {
    for (const data of ['[]', '"texto"', 'null', '123', '{"name":']) {
      const r = await request.post('/api/productos', { headers: { 'Content-Type': 'application/json' }, data });
      expect(r.status(), data).toBe(400);
    }
  });

  test('C3.3 cinco creaciones simultáneas generan cinco productos', async ({ request }) => {
    const rs = await Promise.all(Array.from({ length: 5 }, (_, i) => request.post('/api/productos', { data: body({ name: `TEST CRUD Par${i}` }) })));
    expect(rs.map(r => r.status())).toEqual([201, 201, 201, 201, 201]);
    expect(await countProds({ name: /^TEST CRUD Par/ })).toBe(5);
    expect(new Set((await Promise.all(rs.map(r => r.json()))).map(j => j.id)).size).toBe(5);
  });

  test('C4.2 red caída al guardar: aviso, conserva lo escrito y reintenta', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await page.getByTestId('pf-name').fill('TEST CRUD Red');
    await page.getByTestId('pf-category').selectOption('test-cat');
    await page.getByTestId('pf-price').fill('7000');
    await page.getByTestId('pf-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
    await page.route('**/api/productos', r => (r.request().method() === 'POST' ? r.abort('connectionfailed') : r.continue()));
    await submit(page).click();
    await expect(page.getByText(/Error|Failed to fetch|fetch/i).first()).toBeVisible();
    await expect(page.getByTestId('pf-name')).toHaveValue('TEST CRUD Red');
    await expect(submit(page)).toBeEnabled();
    await page.unroute('**/api/productos');
    await submit(page).click();
    await saved(page);
    expect(await countProds({ name: 'TEST CRUD Red' })).toBe(1);
  });

  test('C4.3 sesión caducada (401) al guardar: aviso y no se pierde lo escrito', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await page.getByTestId('pf-name').fill('TEST CRUD Caducada');
    await page.getByTestId('pf-category').selectOption('test-cat');
    await page.getByTestId('pf-price').fill('7000');
    await page.getByTestId('pf-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
    await page.route('**/api/productos', r => (r.request().method() === 'POST' ? r.fulfill({ status: 401, json: { error: 'No autorizado' } }) : r.continue()));
    await submit(page).click();
    await expect(page.getByText('Error guardando producto')).toBeVisible();
    await expect(page.getByTestId('pf-name')).toHaveValue('TEST CRUD Caducada');
    expect(await countProds({ name: 'TEST CRUD Caducada' })).toBe(0);
  });

  test('C5.3 inyección NoSQL en campos y en la URL se rechaza', async ({ request }) => {
    expect((await request.post('/api/productos', { data: body({ name: { $ne: 1 } }) })).status()).toBe(400);
    expect((await request.post('/api/productos', { data: body({ category: { $gt: '' } }) })).status()).toBe(400);
    expect((await request.post('/api/productos', { data: body({ images: [{ $ne: 1 }] }) })).status()).toBe(400);
    const id = await create(request, { name: 'TEST CRUD NoSQL' });
    await request.patch(`/api/productos/${id}`, { data: { price: { $gt: 0 }, active: { $ne: false } } });
    expect(await prod('TEST CRUD NoSQL')).toMatchObject({ price: 25000, active: true });
    expect((await request.get('/api/productos/%7B%22%24ne%22%3Anull%7D')).status()).toBe(400);
  });

  test('C5.4 un cuerpo enorme se rechaza sin error 500', async ({ request }) => {
    const r = await request.post('/api/productos', { data: body({ name: 'TEST CRUD Grande', description: 'a'.repeat(5_000_000) }) });
    expect([400, 413]).toContain(r.status());
    expect(await countProds({ name: 'TEST CRUD Grande' })).toBe(0);
  });

  test('C5.5 la cookie de sesión es HttpOnly y SameSite=Lax (defensa CSRF)', async () => {
    const src = fs.readFileSync('app/api/admin/login/route.ts', 'utf8');
    expect(src).toMatch(/httpOnly:\s*true/);
    expect(src).toMatch(/sameSite:\s*'lax'/);
  });

  test('C3.1 no se permiten nombres duplicados (sin distinguir mayúsculas ni espacios) → 409', async ({ request }) => {
    await create(request, { name: 'TEST CRUD Unico' });
    for (const name of ['TEST CRUD Unico', 'test crud unico', '  TEST CRUD UNICO  ']) {
      const r = await request.post('/api/productos', { data: body({ name }) });
      expect(r.status(), name).toBe(409);
      expect((await r.json()).error).toBe('Ya existe un producto con ese nombre');
    }
    expect(await countProds({ name: /^TEST CRUD Unico$/i })).toBe(1);
    // un nombre distinto sí se permite
    await create(request, { name: 'TEST CRUD Unico 2' });
  });

  test('C3.1b editar: puede conservar su propio nombre, pero no tomar el de otro producto', async ({ request }) => {
    const a = await create(request, { name: 'TEST CRUD Ed A' });
    await create(request, { name: 'TEST CRUD Ed B' });
    expect((await request.put(`/api/productos/${a}`, { data: body({ name: 'TEST CRUD Ed A', price: 999 }) })).status()).toBe(200);
    expect((await request.put(`/api/productos/${a}`, { data: body({ name: 'test crud ed a' }) })).status()).toBe(200); // cambiar mayúsculas del propio nombre
    const dup = await request.put(`/api/productos/${a}`, { data: body({ name: 'TEST CRUD Ed B' }) });
    expect(dup.status()).toBe(409);
    expect((await prod('test crud ed a'))!.price).toBe(25000); // el segundo PUT (cambio de mayúsculas) usó el precio por defecto del cuerpo
  });

  test('C3.1c la interfaz muestra el motivo cuando el nombre ya existe', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await page.getByTestId('pf-name').fill('test gorra'); // existe "TEST Gorra"
    await page.getByTestId('pf-category').selectOption('test-cat');
    await page.getByTestId('pf-price').fill('1000');
    await page.getByTestId('pf-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
    await submit(page).click();
    await expect(page.getByText('Ya existe un producto con ese nombre')).toBeVisible();
    await expect(page.getByTestId('pf-name')).toHaveValue('test gorra');
    expect(await countProds({ name: /^test gorra$/i })).toBe(1);
  });

  test('C2.7 la categoría debe existir (API → 400)', async ({ request }) => {
    for (const category of ['no-existe', 'TEST-CAT', 'categoria-borrada']) {
      const r = await request.post('/api/productos', { data: body({ name: 'TEST CRUD Cat', category }) });
      expect(r.status(), category).toBe(400);
      expect((await r.json()).error).toBe('La categoría no existe');
    }
    const id = await create(request, { name: 'TEST CRUD Cat OK' });
    const put = await request.put(`/api/productos/${id}`, { data: body({ name: 'TEST CRUD Cat OK', category: 'zzz' }) });
    expect(put.status()).toBe(400);
    expect((await prod('TEST CRUD Cat OK'))!.category).toBe('test-cat');
  });

  test('C2.7b un producto con categoría borrada obliga a elegir una válida al editarlo', async ({ page }) => {
    await withDb(db => db.collection('products').insertOne({ name: 'TEST CRUD Huerfano2', category: 'categoria-borrada', price: 5000, images: ['/images/hero_colombia.jpg'], createdAt: new Date(), updatedAt: new Date() }));
    await openEdit(page, 'TEST CRUD Huerfano2');
    await submit(page).click();
    await expect(page.getByText('Selecciona una categoría')).toBeVisible();
    await page.getByTestId('pf-category').selectOption('test-cat');
    await submit(page).click();
    await saved(page);
    expect((await prod('TEST CRUD Huerfano2'))!.category).toBe('test-cat');
  });
});

// ═════════════════════════ R · LEER ═════════════════════════
test.describe('R · leer', () => {
  test.beforeEach(() => reseed());

  test('R1.4 / R2.3 documentos antiguos con campos ausentes no rompen lista ni edición', async ({ page }) => {
    await withDb(db => db.collection('products').insertOne({ name: 'TEST Legacy', category: 'categoria-borrada', price: 5000, createdAt: new Date() }));
    await openList(page);
    await page.getByPlaceholder('Buscar productos por nombre...').fill('TEST Legacy');
    await expect(rows(page)).toHaveCount(1);
    const problems: string[] = [];
    page.on('pageerror', e => problems.push(e.message));
    await openEdit(page, 'TEST Legacy');
    await expect(page.getByTestId('pf-image')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('R3.3 la lectura pública oculta el costo del proveedor y los productos ocultos', async ({ playwright, baseURL }) => {
    const pub = await anon(playwright, baseURL!);
    const list = await (await pub.get('/api/productos')).json();
    expect(list.length).toBe(await countProds({ active: { $ne: false } }));
    for (const p of list) {
      expect(p).not.toHaveProperty('purchaseCost');
      expect(p.active).not.toBe(false);
    }
    const vari = await prod('TEST P Variantes');
    const one = await (await pub.get(`/api/productos/${vari!._id}`)).json();
    expect(one).not.toHaveProperty('purchaseCost');
    const oculto = await prod('TEST P Oculto');
    expect((await pub.get(`/api/productos/${oculto!._id}`)).status()).toBe(404);
    await pub.dispose();
  });

  test('R3.3b el admin sí ve costo y ocultos', async ({ request }) => {
    const list = await (await request.get('/api/productos')).json();
    expect(list.length).toBe(await countProds());
    const vari = list.find((p: { name: string }) => p.name === 'TEST P Variantes');
    expect(vari.purchaseCost).toBe(20000);
    expect(list.some((p: { active?: boolean }) => p.active === false)).toBe(true);
  });

  test('R3.4 leer no modifica el producto (idempotente)', async ({ request }) => {
    const before = await prod('TEST Gorra');
    for (let i = 0; i < 3; i++) await request.get(`/api/productos/${before!._id}`);
    await request.get('/api/productos');
    expect(await prod('TEST Gorra')).toEqual(before);
  });

  test('R4.4 JSON-LD marca OutOfStock cuando el producto está agotado', async ({ page }) => {
    const ag = await prod('TEST P Agotado');
    await page.goto(`/producto/${ag!._id}`);
    const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).map(t => JSON.parse(t));
    expect(ld.find(x => x['@type'] === 'Product').offers.availability).toBe('https://schema.org/OutOfStock');
  });

  test('R4.5 el HTML público no contiene el costo del proveedor ni campos internos', async ({ page }) => {
    const vari = await prod('TEST P Variantes');
    for (const url of ['/', `/producto/${vari!._id}`]) {
      const html = await (await page.request.get(url)).text();
      expect(html, url).not.toContain('purchaseCost');
      expect(html, url).not.toContain('"stockDecremented"');
    }
  });
});

// ═════════════════════════ U · ACTUALIZAR ═════════════════════════
test.describe('U · actualizar', () => {
  test.beforeEach(() => reseed());
  const FIELDS = ['name', 'category', 'price', 'purchaseCost', 'description', 'images', 'variantGroups', 'active', 'freeShipping', 'soldOut', 'lastUnits', 'showPopup', 'stock', 'stockTracked', 'position'] as const;

  async function editAndCompare(page: Page, change: () => Promise<void>, changed: string[]) {
    const before = (await prod('TEST P Variantes'))!;
    await openEdit(page, 'TEST P Variantes');
    await change();
    await submit(page).click();
    await saved(page);
    const after = (await withDb(db => db.collection('products').findOne({ _id: before._id })))!;
    for (const k of FIELDS) {
      if (changed.includes(k)) expect(after[k], `${k} debía cambiar`).not.toEqual(before[k]);
      else expect(after[k], `${k} no debía cambiar`).toEqual(before[k]);
    }
    return after;
  }

  test('U1.2 cambiar solo el nombre', async ({ page }) => {
    const a = await editAndCompare(page, () => page.getByTestId('pf-name').fill('TEST P Variantes Renombrado'), ['name']);
    expect(a.name).toBe('TEST P Variantes Renombrado');
  });
  test('U1.2 cambiar solo la descripción', async ({ page }) => {
    await editAndCompare(page, () => page.getByTestId('pf-description').fill('Nueva descripción'), ['description']);
  });
  test('U1.2 cambiar solo el costo', async ({ page }) => {
    await editAndCompare(page, () => page.getByTestId('pf-cost').fill('21000'), ['purchaseCost']);
  });
  test('U1.2 cambiar solo la categoría', async ({ page }) => {
    await editAndCompare(page, async () => { await page.getByTestId('pf-category').selectOption('test-otra'); }, ['category']);
  });
  test('U1.2 cambiar solo las variantes', async ({ page }) => {
    await editAndCompare(page, () => page.getByPlaceholder('Ej: S, M, L, XL, XXL').first().fill('S, M, L, XL'), ['variantGroups']);
  });
  test('U1.2 cada interruptor cambia solo su campo', async ({ page }) => {
    for (const [label, field] of [['Toggle visibilidad', 'active'], ['Toggle envío gratis', 'freeShipping'], ['Toggle agotado', 'soldOut'], ['Toggle últimas unidades', 'lastUnits']] as const) {
      await reseed();
      await editAndCompare(page, () => page.getByLabel(label).click(), [field]);
    }
  });

  test('U1.3 editar conserva la posición manual del producto', async ({ page }) => {
    const before = (await prod('TEST P Variantes'))!;
    await openEdit(page, 'TEST P Variantes');
    await page.getByTestId('pf-price').fill('46000');
    await submit(page).click();
    await saved(page);
    expect((await prod('TEST P Variantes'))!.position).toBe(before.position);
  });

  test('U1.4 la edición conserva campos que el formulario no maneja', async ({ page }) => {
    await withDb(db => db.collection('products').updateOne({ name: 'TEST P Variantes' }, { $set: { legacyNote: 'no tocar', sku: 'ABC-1' } }));
    await openEdit(page, 'TEST P Variantes');
    await page.getByTestId('pf-price').fill('46000');
    await submit(page).click();
    await saved(page);
    expect(await prod('TEST P Variantes')).toMatchObject({ legacyNote: 'no tocar', sku: 'ABC-1', price: 46000 });
  });

  test('U1.6 desactivar el control de stock conserva la cantidad guardada', async ({ page }) => {
    await openEdit(page, 'TEST P Stock3');
    await page.getByLabel('Toggle stock tracking').click();
    await submit(page).click();
    await saved(page);
    expect(await prod('TEST P Stock3')).toMatchObject({ stockTracked: false, stock: 3 });
  });

  test('U1.8 renombrar actualiza la ficha pública sin cambiar la URL', async ({ page }) => {
    const id = await openEdit(page, 'TEST P Gratis');
    await page.getByTestId('pf-name').fill('TEST P Gratis Nuevo Nombre');
    await submit(page).click();
    await saved(page);
    await page.goto(`/producto/${id}`);
    await expect(page).toHaveTitle(/Gratis Nuevo Nombre/);
    await expect(page.locator('h1')).toContainText('Gratis Nuevo Nombre');
  });

  test('U1.9 guardar sin cambios no altera datos; solo mueve updatedAt', async ({ page }) => {
    const before = (await prod('TEST P Variantes'))!;
    await openEdit(page, 'TEST P Variantes');
    await submit(page).click();
    await saved(page);
    const after = (await prod('TEST P Variantes'))!;
    for (const k of FIELDS) expect(after[k], k).toEqual(before[k]);
    expect(+after.updatedAt).toBeGreaterThan(+before.updatedAt);
  });

  test('U2.2 PATCH ignora campos no permitidos', async ({ request }) => {
    const p = (await prod('TEST Gorra'))!;
    await request.patch(`/api/productos/${p._id}`, { data: { name: 'Hack', images: ['x'], category: 'otra', active: false } });
    const a = (await prod('TEST Gorra'))!;
    expect(a).toMatchObject({ name: 'TEST Gorra', category: 'test', active: false });
    expect(a.images).toEqual(p.images);
  });

  test('U2.3 PATCH sobre un producto inexistente → 404', async ({ request }) => {
    expect((await request.patch('/api/productos/000000000000000000000000', { data: { active: false } })).status()).toBe(404);
  });

  test('U3.1 imágenes en edición: añadir, mover, quitar y guardar', async ({ page }) => {
    let n = 0;
    await page.route('**/api/upload', r => r.fulfill({ json: { url: ['/images/portada.jpeg', '/images/camiseta_100_anos.jpg'][n++ % 2] } }));
    await openEdit(page, 'TEST P Variantes');
    await page.getByTestId('pf-file').setInputFiles([
      { name: 'a.png', mimeType: 'image/png', buffer: PNG },
      { name: 'b.png', mimeType: 'image/png', buffer: PNG },
    ]);
    await expect(page.getByTestId('pf-image')).toHaveCount(3);
    // mover la última al inicio
    await page.getByTestId('pf-image').nth(2).hover();
    await page.getByTestId('pf-image').nth(2).getByTitle('Mover izquierda').click();
    await page.getByTestId('pf-image').nth(1).hover();
    await page.getByTestId('pf-image').nth(1).getByTitle('Mover izquierda').click();
    // quitar la última
    await page.getByTestId('pf-image').nth(2).hover();
    await page.getByTestId('pf-image').nth(2).getByTitle('Eliminar').click();
    await page.locator('.swal2-confirm').click();
    await expect(page.getByTestId('pf-image')).toHaveCount(2);
    await submit(page).click();
    await saved(page);
    expect((await prod('TEST P Variantes'))!.images).toEqual(['/images/camiseta_100_anos.jpg', IMG]);
  });

  test('U3.2 sin imágenes no se puede guardar', async ({ page }) => {
    await openEdit(page, 'TEST P Variantes');
    await page.getByTestId('pf-image').first().hover();
    await page.getByTestId('pf-image').first().getByTitle('Eliminar').click();
    await page.locator('.swal2-confirm').click();
    await submit(page).click();
    await expect(page.getByText('Agrega al menos una imagen')).toBeVisible();
    expect((await prod('TEST P Variantes'))!.images).toHaveLength(1);
  });

  test('U3.3 cambiar la imagen principal se refleja en admin y tienda', async ({ page, request }) => {
    const p = (await prod('TEST P Gratis'))!;
    const put = await request.put(`/api/productos/${p._id}`, { data: body({ name: 'TEST P Gratis', images: [IMG2, IMG] }) });
    expect(put.status()).toBe(200);
    await openList(page);
    await expect(row(page, 'TEST P Gratis').locator('img')).toHaveAttribute('src', /portada/);
    await page.goto('/');
    await expect(page.locator(`a[href="/producto/${p._id}"] img`).first()).toHaveAttribute('src', /portada/);
  });

  test('U4.1 dos pestañas editan el mismo producto: gana la última, sin corrupción', async ({ page, context }) => {
    await openEdit(page, 'TEST P Gratis');
    const b = await context.newPage();
    await openEdit(b, 'TEST P Gratis');
    await page.getByTestId('pf-price').fill('111');
    await submit(page).click();
    await saved(page);
    await b.getByTestId('pf-price').fill('222');
    await submit(b).click();
    await saved(b);
    const p = (await prod('TEST P Gratis'))!;
    expect(p.price).toBe(222);
    expect(p.name).toBe('TEST P Gratis');
    expect(p.images).toHaveLength(1);
  });

  test('U4.2 editar no pisa el stock descontado por un pedido mientras se editaba', async ({ page }) => {
    await openEdit(page, 'TEST P Stock3'); // se abre con stock 3
    await withDb(db => db.collection('products').updateOne({ name: 'TEST P Stock3' }, { $set: { stock: 1 } })); // entra un pedido
    await page.getByTestId('pf-description').fill('Cambio de descripción');
    await submit(page).click();
    await saved(page);
    expect(await prod('TEST P Stock3')).toMatchObject({ description: 'Cambio de descripción', stock: 1 });
  });

  test('U4.2b si el usuario sí cambia el stock, se guarda su valor', async ({ page }) => {
    await openEdit(page, 'TEST P Stock3');
    await page.getByTestId('pf-stock').fill('10');
    await submit(page).click();
    await saved(page);
    expect((await prod('TEST P Stock3'))!.stock).toBe(10);
  });

  test('U4.3 editar un producto que otra persona eliminó muestra error y no recrea nada', async ({ page }) => {
    await openEdit(page, 'TEST P Gratis');
    await withDb(db => db.collection('products').deleteOne({ name: 'TEST P Gratis' }));
    await page.getByTestId('pf-price').fill('999');
    await submit(page).click();
    await expect(page.getByText('Error guardando producto')).toBeVisible();
    expect(await countProds({ name: 'TEST P Gratis' })).toBe(0);
  });

  test('U5.2 / U5.3 reordenar varias veces seguidas y con ids repetidos no da error 500', async ({ request }) => {
    const ids = (await withDb(db => db.collection('products').find({}).sort({ position: 1 }).project({ _id: 1 }).toArray())).map(p => String(p._id));
    const reversed = [...ids].reverse();
    const [a, b] = await Promise.all([
      request.post('/api/admin/reorder', { data: { collection: 'products', ids } }),
      request.post('/api/admin/reorder', { data: { collection: 'products', ids: reversed } }),
    ]);
    expect([a.status(), b.status()]).toEqual([200, 200]);
    const dup = await request.post('/api/admin/reorder', { data: { collection: 'products', ids: [ids[0], ids[0], ids[1]] } });
    expect(dup.status()).toBeLessThan(500);
    const miss = await request.post('/api/admin/reorder', { data: { collection: 'products', ids: ids.slice(0, 3) } });
    expect(miss.status()).toBe(200);
  });

  test('U6.2 renombrar y ocultar un producto no rompe el gestor de pedidos', async ({ page, request }) => {
    const p = (await prod('TEST Gorra'))!;
    await request.put(`/api/productos/${p._id}`, { data: body({ name: 'TEST Gorra Renombrada', category: 'test', active: false }) });
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/admin/pedidos/v2');
    await page.getByRole('button', { name: 'Ver todos' }).click();
    await expect(page.locator('[data-testid="order-card"][data-order-id="TEST-PAGADO"]')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

// ═════════════════════════ D · ELIMINAR ═════════════════════════
test.describe('D · eliminar', () => {
  test.beforeEach(() => reseed());

  test('D1.3 / D1.4 eliminar dos veces: 200 y luego 404; inexistente → 404', async ({ request }) => {
    const id = await create(request, { name: 'TEST CRUD Borrar' });
    expect((await request.delete(`/api/productos/${id}`)).status()).toBe(200);
    expect((await request.delete(`/api/productos/${id}`)).status()).toBe(404);
    expect((await request.delete('/api/productos/000000000000000000000000')).status()).toBe(404);
  });

  test('D1.5 dos eliminaciones simultáneas: una gana, ninguna da 500', async ({ request }) => {
    const id = await create(request, { name: 'TEST CRUD Borrar2' });
    const rs = await Promise.all([request.delete(`/api/productos/${id}`), request.delete(`/api/productos/${id}`)]);
    const codes = rs.map(r => r.status()).sort();
    expect(codes[0]).toBe(200);
    expect(codes[1]).toBeLessThan(500);
    expect(await countProds({ name: 'TEST CRUD Borrar2' })).toBe(0);
  });

  test('D3.1 eliminar un producto con pedidos: los pedidos conservan su copia y el gestor funciona', async ({ page, request }) => {
    const p = (await prod('TEST Gorra'))!;
    const before = await withDb(db => db.collection('orders').findOne({ orderId: 'TEST-PAGADO' }));
    expect((await request.delete(`/api/productos/${p._id}`)).status()).toBe(200);
    const after = await withDb(db => db.collection('orders').findOne({ orderId: 'TEST-PAGADO' }));
    expect(after!.items).toEqual(before!.items);
    expect(after!.items[0].product.name).toBe('TEST Gorra');
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/admin/pedidos/v2');
    await page.getByRole('button', { name: 'Ver todos' }).click();
    await expect(page.locator('[data-testid="order-card"][data-order-id="TEST-PAGADO"]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('D3.2 confirmar un pedido cuyo producto ya no existe no falla ni descuenta otro producto', async ({ request }) => {
    await withDb(db => db.collection('products').deleteOne({ name: 'TEST Camiseta Stock' }));
    const other = (await prod('TEST P Stock3'))!.stock;
    const r = await request.put('/api/orders', { data: { orderId: 'TEST-NUEVO-A', status: 'CONFIRMADO' } });
    expect(r.status()).toBe(200);
    expect((await prod('TEST P Stock3'))!.stock).toBe(other);
    expect((await withDb(db => db.collection('orders').findOne({ orderId: 'TEST-NUEVO-A' })))!.status).toBe('CONFIRMADO');
  });

  test('D3.4 borrar una categoría deja los productos en pie (huérfanos) y el admin sigue funcionando', async ({ page, request }) => {
    await create(request, { name: 'TEST CRUD Huerfano', category: 'test-otra' });
    const cat = await withDb(db => db.collection('categories').findOne({ slug: 'test-otra' }));
    expect((await request.delete(`/api/categorias/${cat!._id}`)).status()).toBe(200);
    await openList(page);
    await expect(row(page, 'TEST CRUD Huerfano')).toBeVisible();
    await openEdit(page, 'TEST CRUD Huerfano');
  });

  test('D4.2 URLs de productos inexistentes responden 404 (no 500)', async ({ page }) => {
    for (const id of ['000000000000000000000000', 'abc', '%7B%7D']) {
      expect((await page.request.get(`/producto/${id}`)).status(), id).toBe(404);
    }
  });

  test('D5.1 ocultar y volver a mostrar desde el formulario se refleja en la tienda', async ({ page }) => {
    const id = await openEdit(page, 'TEST P Gratis');
    await page.getByLabel('Toggle visibilidad').click();
    await submit(page).click();
    await saved(page);
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(404);
    await openEdit(page, 'TEST P Gratis');
    await page.getByLabel('Toggle visibilidad').click();
    await submit(page).click();
    await saved(page);
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(200);
  });

  test('D2.1 "Eliminar" pide confirmación; cancelar no cambia nada', async ({ page }) => {
    await openEdit(page, 'TEST P Gratis');
    await page.getByTestId('pf-delete').click();
    await expect(page.locator('.swal2-popup')).toContainText('¿Eliminar este producto?');
    await page.locator('.swal2-cancel').click();
    expect(await prod('TEST P Gratis')).toMatchObject({ active: true });
    await expect(page).toHaveURL(/\/admin\/productos\/[0-9a-f]{24}$/);
  });

  test('D2.2 confirmar oculta el producto (no lo borra): sigue en admin, desaparece de la tienda', async ({ page }) => {
    const id = await openEdit(page, 'TEST P Gratis');
    await page.getByTestId('pf-delete').click();
    await page.locator('.swal2-confirm').click();
    await saved(page);
    await expect(page.locator('.swal2-toast', { hasText: 'Producto eliminado' })).toBeVisible();
    const doc = await prod('TEST P Gratis');
    expect(doc).not.toBeNull(); // el documento sigue existiendo
    expect(doc!.active).toBe(false);
    await expect(row(page, 'TEST P Gratis')).toContainText('Oculto');
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(404);
  });

  test('D2.3 un producto ya oculto no muestra el botón; en "nuevo" tampoco', async ({ page }) => {
    await openEdit(page, 'TEST P Oculto');
    await expect(page.getByTestId('pf-delete')).toHaveCount(0);
    await openNew(page);
    await expect(page.getByTestId('pf-delete')).toHaveCount(0);
  });

  test('D2.4 error del servidor al eliminar: aviso y el producto sigue visible', async ({ page }) => {
    await openEdit(page, 'TEST P Gratis');
    await page.route('**/api/productos/*', r => (r.request().method() === 'PATCH' ? r.fulfill({ status: 500, json: { error: 'x' } }) : r.continue()));
    await page.getByTestId('pf-delete').click();
    await page.locator('.swal2-confirm').click();
    await expect(page.getByText('No se pudo eliminar el producto')).toBeVisible();
    expect((await prod('TEST P Gratis'))!.active).toBe(true);
  });

  test('D2.5 el pedido con ese producto no cambia al eliminarlo', async ({ page }) => {
    const before = await withDb(db => db.collection('orders').findOne({ orderId: 'TEST-PAGADO' }));
    await openEdit(page, 'TEST Gorra');
    await page.getByTestId('pf-delete').click();
    await page.locator('.swal2-confirm').click();
    await saved(page);
    expect(await withDb(db => db.collection('orders').findOne({ orderId: 'TEST-PAGADO' }))).toEqual(before);
  });
  test.fixme('D3.3 / D5.3 el checkout rechaza productos ocultos o eliminados (hoy POST /api/orders no valida productos)', async () => {});
});

// ═════════════════════════ X · transversales ═════════════════════════
test.describe('X · transversales', () => {
  test.beforeEach(() => reseed());
  test.afterAll(() => withDb(db => db.collection('orders').deleteMany({ 'shippingDetails.name': /^TEST CRUD/ })).then(() => undefined));

  test('X1 ciclo de vida completo: crear → tienda → editar → pedido → confirmar → ocultar → eliminar', async ({ page, request }) => {
    // crear por UI
    await mockUpload(page);
    await openNew(page);
    await page.getByTestId('pf-name').fill('TEST CRUD Ciclo');
    await page.getByTestId('pf-category').selectOption('test-cat');
    await page.getByTestId('pf-price').fill('40000');
    await page.getByLabel('Toggle stock tracking').click();
    await page.getByTestId('pf-stock').fill('5');
    await page.getByTestId('pf-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
    await submit(page).click();
    await saved(page);
    const p = (await prod('TEST CRUD Ciclo'))!;
    const id = String(p._id);

    // visible en la tienda
    await page.goto('/');
    await expect(page.locator(`a[href="/producto/${id}"]`).first()).toBeVisible();

    // editar precio y stock por UI
    await openEdit(page, 'TEST CRUD Ciclo');
    await page.getByTestId('pf-price').fill('42000');
    await page.getByTestId('pf-stock').fill('4');
    await submit(page).click();
    await saved(page);
    expect(await prod('TEST CRUD Ciclo')).toMatchObject({ price: 42000, stock: 4 });

    // pedido y confirmación: descuenta stock
    const order = await request.post('/api/orders', {
      data: {
        items: [{ product: snapshot((await prod('TEST CRUD Ciclo'))!), quantity: 3 }],
        totalPrice: 42000 * 3 + 10000, shippingPrice: 10000, paymentMethod: 'WHATSAPP',
        shippingDetails: { name: 'TEST CRUD Cliente', address: 'Calle 1', phone: '3000000099', city: 'Cali', department: 'Valle del Cauca' },
      },
    });
    expect(order.status()).toBe(201);
    const { orderId } = await order.json();
    expect((await request.put('/api/orders', { data: { orderId, status: 'CONFIRMADO' } })).status()).toBe(200);
    expect((await prod('TEST CRUD Ciclo'))!.stock).toBe(1);

    // el admin lo muestra con stock bajo
    await openList(page);
    await page.getByPlaceholder('Buscar productos por nombre...').fill('TEST CRUD Ciclo');
    await expect(rows(page)).toHaveCount(1);

    // confirmar otro pedido que excede el stock deja el producto agotado
    const order2 = await request.post('/api/orders', {
      data: {
        items: [{ product: snapshot((await prod('TEST CRUD Ciclo'))!), quantity: 1 }],
        totalPrice: 52000, shippingPrice: 10000, paymentMethod: 'WHATSAPP',
        shippingDetails: { name: 'TEST CRUD Cliente', address: 'Calle 1', phone: '3000000099' },
      },
    });
    const { orderId: o2 } = await order2.json();
    await request.put('/api/orders', { data: { orderId: o2, status: 'CONFIRMADO' } });
    expect(await prod('TEST CRUD Ciclo')).toMatchObject({ stock: 0, soldOut: true });
    await page.goto(`/producto/${id}`);
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(200);

    // ocultar → 404; eliminar → 404; los pedidos quedan intactos
    await request.patch(`/api/productos/${id}`, { data: { active: false } });
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(404);
    expect((await request.delete(`/api/productos/${id}`)).status()).toBe(200);
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(404);
    const kept = await withDb(db => db.collection('orders').findOne({ orderId }));
    expect(kept!.items[0].product.name).toBe('TEST CRUD Ciclo');
    expect(kept!.items[0].quantity).toBe(3);
  });

  test('X4 rendimiento: 50 productos por la API y la lista sigue fluida', async ({ page, request }) => {
    const t0 = Date.now();
    for (let i = 0; i < 50; i++) await create(request, { name: `TEST CRUD Masivo ${i}` });
    expect(Date.now() - t0, 'creación de 50').toBeLessThan(40_000);
    const t1 = Date.now();
    await openList(page);
    expect(await countProds({ name: /^TEST CRUD Masivo/ })).toBe(50);
    await page.getByPlaceholder('Buscar productos por nombre...').fill('TEST CRUD Masivo');
    await expect(rows(page)).toHaveCount(50);
    expect(Date.now() - t1, 'lista + filtro').toBeLessThan(15_000);
  });

  test('X5 el formulario no tiene errores de consola ni de página', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
    page.on('pageerror', e => problems.push(e.message));
    await openNew(page);
    await openEdit(page, 'TEST P Variantes');
    expect(problems, problems.join('\n')).toEqual([]);
  });

  test('X5b los botones principales se pueden usar con teclado (Tab llega a Crear producto)', async ({ page }) => {
    await openNew(page);
    await page.getByTestId('pf-name').focus();
    let reached = false;
    for (let i = 0; i < 60 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await submit(page).evaluate(el => el === document.activeElement);
    }
    expect(reached).toBe(true);
  });

  test('X5c las etiquetas del formulario están asociadas a sus campos', async ({ page }) => {
    await openNew(page);
    await page.getByLabel('Nombre', { exact: true }).fill('TEST CRUD Etiquetas');
    await expect(page.getByTestId('pf-name')).toHaveValue('TEST CRUD Etiquetas');
    await page.getByLabel('Categoría', { exact: true }).selectOption('test-cat');
    await page.getByLabel('Precio (COP)').fill('1234');
    await page.getByLabel(/Costo de compra/).fill('500');
    await page.getByLabel('Descripción', { exact: true }).fill('hola');
    await page.getByRole('button', { name: '+ Agregar grupo' }).click();
    await page.getByLabel('Nombre del grupo').fill('Talla');
    await page.getByLabel(/^Opciones/).fill('S, M');
    await page.getByLabel('Toggle stock tracking').click();
    await page.getByLabel('Unidades disponibles').fill('3');
    await expect(page.getByTestId('pf-price')).toHaveValue('1234');
    await expect(page.getByTestId('pf-cost')).toHaveValue('500');
    await expect(page.getByTestId('pf-stock')).toHaveValue('3');
  });
  test.fixme('PUT /api/orders y POST /api/orders exigen validar quién llama y los precios (hoy aceptan cualquier petición)', async () => {});
});

// ═════════════════════════ X2 · rol editor (gestión de la tienda, sin privilegios de administrador) ═════════════════════════
test.describe('X2 · rol editor', () => {
  test.beforeEach(() => reseed());
  const editorState = () => ({
    cookies: [{ name: 'admin_session', value: signSession({ userId: 'e2e-editor', email: 'editor@example.invalid', role: 'editor' }), domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax' as const, expires: -1 }],
    origins: [],
  });
  test.use({ storageState: editorState() });

  test('el editor gestiona la tienda: crea, edita, oculta y reordena productos', async ({ request }) => {
    const id = await create(request, { name: 'TEST CRUD Editor' });
    expect((await request.put(`/api/productos/${id}`, { data: body({ name: 'TEST CRUD Editor', price: 777 }) })).status()).toBe(200);
    expect((await request.patch(`/api/productos/${id}`, { data: { active: false } })).status()).toBe(200);
    expect((await request.post('/api/admin/reorder', { data: { collection: 'products', ids: [id] } })).status()).toBe(200);
    expect((await request.get('/api/admin/me')).status()).toBe(200);
    expect((await (await request.get('/api/admin/me')).json()).role).toBe('editor');
  });

  test('el editor puede abrir pedidos, productos y categorías', async ({ page }) => {
    for (const url of ['/admin', '/admin/productos', '/admin/categorias', '/admin/pedidos/v2']) {
      const res = await page.goto(url);
      expect(res!.status(), url).toBe(200);
      await expect(page).toHaveURL(new RegExp(url + '$'));
    }
  });

  test('las páginas de administrador redirigen al panel', async ({ page }) => {
    for (const url of ['/admin/usuarios', '/admin/configuracion']) {
      await page.goto(url);
      await expect(page, url).toHaveURL(/\/admin$/);
    }
  });

  test('el menú no muestra Usuarios ni Configuración', async ({ page }) => {
    await page.goto('/admin/productos');
    await expect(page.getByRole('link', { name: 'Productos' }).first()).toBeVisible();
    await expect(page.locator('a[href="/admin/usuarios"]')).toHaveCount(0);
    await expect(page.locator('a[href="/admin/configuracion"]')).toHaveCount(0);
  });

  test('la API de usuarios responde 403 a un editor (GET, POST, PUT, DELETE)', async ({ request }) => {
    const id = '000000000000000000000000';
    expect((await request.get('/api/admin/usuarios')).status()).toBe(403);
    expect((await request.post('/api/admin/usuarios', { data: { name: 'x', email: 'x@x.co', password: 'secreto1', role: 'admin' } })).status()).toBe(403);
    expect((await request.put(`/api/admin/usuarios/${id}`, { data: { name: 'x', email: 'x@x.co', role: 'admin' } })).status()).toBe(403);
    expect((await request.delete(`/api/admin/usuarios/${id}`)).status()).toBe(403);
    expect(await withDb(db => db.collection('admin_users').countDocuments({ email: 'x@x.co' }))).toBe(0);
  });

  test('configuración y mantenimiento son solo para administradores (403)', async ({ request }) => {
    expect((await request.put('/api/admin/configuracion', { data: { announcement: { text: 'hack', enabled: true } } })).status()).toBe(403);
    expect((await request.post('/api/admin/cleanup-pending')).status()).toBe(403);
  });
});

test.describe('X2 · el administrador conserva todos sus privilegios', () => {
  test('ve Usuarios y Configuración y puede usar sus APIs', async ({ page, request }) => {
    expect((await (await request.get('/api/admin/me')).json()).role).toBe('admin');
    expect((await request.get('/api/admin/usuarios')).status()).toBe(200);
    expect((await request.get('/api/admin/configuracion')).status()).toBe(200);
    await page.goto('/admin/productos');
    await expect(page.locator('a[href="/admin/usuarios"]').first()).toBeVisible();
    await expect(page.locator('a[href="/admin/configuracion"]').first()).toBeVisible();
    expect((await page.goto('/admin/usuarios'))!.status()).toBe(200);
    await expect(page).toHaveURL(/\/admin\/usuarios$/);
  });

  test('sin sesión, las APIs de administrador devuelven 401', async ({ playwright, baseURL }) => {
    const pub = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    expect((await pub.get('/api/admin/usuarios')).status()).toBe(401);
    expect((await pub.get('/api/admin/me')).status()).toBe(401);
    expect((await pub.put('/api/admin/configuracion', { data: {} })).status()).toBe(401);
    await pub.dispose();
  });
});
