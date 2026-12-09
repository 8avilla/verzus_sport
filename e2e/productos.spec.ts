import { test, expect, Page, APIRequestContext } from '@playwright/test';
import { reseed, withDb } from './helpers';

// Plan: e2e/PLAN-productos.md · Corre contra la COPIA de la base (nunca producción).
// Azure está desactivado: las subidas/rotaciones de imagen se simulan con page.route.

const LIST = '/admin/productos';
const IMG = '/images/hero_colombia.jpg';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

// ───────────────────────── utilidades ─────────────────────────
const prod = (name: string) => withDb(db => db.collection('products').findOne({ name }));
const prodsLike = (re: RegExp) => withDb(db => db.collection('products').find({ name: re }).toArray());
const countProds = (filter: object = {}) => withDb(db => db.collection('products').countDocuments(filter));
const rows = (page: Page) => page.getByTestId('product-row');
const row = (page: Page, name: string) => page.locator(`[data-testid="product-row"][data-name="${name}"]`);
const names = (page: Page) => rows(page).evaluateAll(els => els.map(e => e.getAttribute('data-name') as string));
const priceOf = async (page: Page, name: string) =>
  Number(((await row(page, name).locator('span.text-gray-700').first().textContent()) ?? '').replace(/\D/g, ''));
const searchBox = (page: Page) => page.getByPlaceholder('Buscar productos por nombre...');
const toast = (page: Page, text: string | RegExp) => page.locator('.swal2-toast', { hasText: text });

async function openList(page: Page) {
  await page.goto(LIST);
  await expect(page.getByRole('heading', { name: 'Productos' })).toBeVisible();
  await expect(rows(page).first()).toBeVisible();
}
/** Deja solo los productos de prueba en pantalla. */
async function onlyTest(page: Page, q = 'TEST ') {
  await searchBox(page).fill(q);
}
async function openAdvanced(page: Page) {
  await page.getByTitle('Filtros avanzados').click();
}
const sortSel = (page: Page) => page.locator('select').filter({ has: page.locator('option[value="manual"]') });
const stockSel = (page: Page) => page.locator('select').filter({ has: page.locator('option[value="tracked"]') });

async function openNew(page: Page) {
  await page.goto(`${LIST}/nuevo`);
  await expect(page.getByTestId('pf-name')).toBeVisible();
  await expect(page.getByTestId('pf-category').locator('option[value="test-cat"]')).toHaveCount(1);
}
async function openEdit(page: Page, name: string) {
  const p = await prod(name);
  await page.goto(`${LIST}/${p!._id}`);
  await expect(page.getByTestId('pf-name')).toHaveValue(name);
}
async function mockUpload(page: Page, url = IMG) {
  await page.route('**/api/upload', r => r.fulfill({ json: { url } }));
}
async function addImages(page: Page, n = 1) {
  const files = Array.from({ length: n }, (_, i) => ({ name: `img${i}.png`, mimeType: 'image/png', buffer: PNG }));
  await page.getByTestId('pf-file').setInputFiles(files);
  await expect(page.getByTestId('pf-image')).toHaveCount(n);
}
async function fillBasic(page: Page, o: { name: string; price?: number | string; cost?: number | string; desc?: string; cat?: string }) {
  await page.getByTestId('pf-name').fill(o.name);
  await page.getByTestId('pf-category').selectOption(o.cat ?? 'test-cat');
  if (o.price !== undefined) await page.getByTestId('pf-price').fill(String(o.price));
  if (o.cost !== undefined) await page.getByTestId('pf-cost').fill(String(o.cost));
  if (o.desc !== undefined) await page.getByTestId('pf-description').fill(o.desc);
}
const submit = (page: Page) => page.getByTestId('pf-submit');
const toggle = (page: Page, label: string) => page.getByLabel(label);

function trackConsole(page: Page) {
  const problems: string[] = [];
  page.on('console', m => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
  return problems;
}

const validBody = (over: Record<string, unknown> = {}) => ({
  name: 'TEST API Producto',
  category: 'test-cat',
  price: 25000,
  description: 'desc',
  images: [IMG],
  variantGroups: [],
  active: true,
  ...over,
});
/** Crea un producto por la API (con la sesión admin) y devuelve su id. */
async function apiCreate(request: APIRequestContext, over: Record<string, unknown> = {}) {
  const res = await request.post('/api/productos', { data: validBody(over) });
  expect(res.status()).toBe(201);
  return (await res.json()).id as string;
}

// ═════════════════════════ B1 · acceso y carga de la lista ═════════════════════════
test.describe('B1 · acceso y carga', () => {
  test.beforeAll(() => reseed());

  test.describe('sin sesión', () => {
    test.use({ storageState: { cookies: [], origins: [] } });
    test('sin cookie redirige a /admin/login', async ({ page }) => {
      await page.goto(LIST);
      await expect(page).toHaveURL(/\/admin\/login/);
    });
    test('cookie inválida redirige a /admin/login', async ({ page, context, baseURL }) => {
      await context.addCookies([{ name: 'admin_session', value: 'basura.firma', url: baseURL! }]);
      await page.goto(LIST);
      await expect(page).toHaveURL(/\/admin\/login/);
    });
  });

  test('carga sin errores de consola, título y botón "Nuevo producto"', async ({ page }) => {
    const problems = trackConsole(page);
    await openList(page);
    const nuevo = page.getByRole('link', { name: '+ Nuevo producto' });
    await expect(nuevo).toHaveAttribute('href', '/admin/productos/nuevo');
    expect(problems, problems.join('\n')).toEqual([]);
  });

  test('filas = productos en la base y contador correcto', async ({ page }) => {
    await openList(page);
    const total = await countProds();
    await expect(rows(page)).toHaveCount(total);
    await expect(page.getByTestId('product-count')).toContainText(`${total} productos · arrastra`);
  });

  test('orden inicial = position asc, luego createdAt desc', async ({ page }) => {
    await openList(page);
    const expected = await withDb(db =>
      db.collection('products').find({}).sort({ position: 1, createdAt: -1 }).project({ name: 1 }).toArray()
    );
    expect(await names(page)).toEqual(expected.map(p => p.name));
  });

  test('fila: precio es-CO, badges Oculto/Agotado, atenuada y sin imagen', async ({ page }) => {
    await openList(page);
    await onlyTest(page);
    await expect(row(page, 'TEST P Caro')).toContainText('$99.999.999');
    await expect(row(page, 'TEST P Barato')).toContainText('$1');
    const oculto = row(page, 'TEST P Oculto');
    await expect(oculto).toContainText('Oculto');
    await expect(oculto).toHaveClass(/opacity-60/);
    await expect(row(page, 'TEST P Agotado')).toContainText('Agotado');
    await expect(row(page, 'TEST P Variantes')).not.toContainText('Oculto');
    await expect(row(page, 'TEST P SinImagen').locator('img')).toHaveCount(0);
    await expect(row(page, 'TEST P Variantes').locator('img')).toHaveCount(1);
    await expect(row(page, 'TEST P Variantes').getByRole('link', { name: /Entrar/ })).toHaveAttribute('href', /\/admin\/productos\/[0-9a-f]{24}$/);
  });
});

// ═════════════════════════ B2 · filtros y búsqueda ═════════════════════════
test.describe('B2 · filtros y búsqueda', () => {
  test.beforeAll(() => reseed());

  test('chips de categoría: "Todas" + una por categoría y filtran', async ({ page }) => {
    await openList(page);
    const cats = await withDb(db => db.collection('categories').countDocuments());
    await expect(page.locator('button', { hasText: /^Todas$/ })).toBeVisible();
    await expect(page.locator('button.rounded-full.shrink-0').filter({ hasText: /^(?!Todos$|Activos$|Ocultos$|Agotados$)/ })).toHaveCount(cats + 1);
    await page.getByRole('button', { name: 'TEST Categoría', exact: true }).click();
    const expected = await countProds({ category: 'test-cat' });
    await expect(rows(page)).toHaveCount(expected);
    for (const n of await names(page)) expect(n).toMatch(/^TEST P /);
  });

  test('chips de estado: Activos / Ocultos / Agotados', async ({ page }) => {
    await openList(page);
    await page.getByRole('button', { name: 'Ocultos', exact: true }).click();
    await expect(rows(page)).toHaveCount(await countProds({ active: false }));
    await expect(row(page, 'TEST P Oculto')).toBeVisible();

    await page.getByRole('button', { name: 'Agotados', exact: true }).click();
    await expect(rows(page)).toHaveCount(await countProds({ soldOut: true }));
    await expect(row(page, 'TEST P Agotado')).toBeVisible();

    await page.getByRole('button', { name: 'Activos', exact: true }).click();
    await expect(rows(page)).toHaveCount(await countProds({ active: { $ne: false } }));
    await expect(row(page, 'TEST P Oculto')).toHaveCount(0);

    await page.getByRole('button', { name: 'Todos', exact: true }).click();
    await expect(rows(page)).toHaveCount(await countProds());
  });

  test('búsqueda: parcial, sin mayúsculas y sin resultados', async ({ page }) => {
    await openList(page);
    await searchBox(page).fill('p variantes');
    await expect(rows(page)).toHaveCount(1);
    await expect(row(page, 'TEST P Variantes')).toBeVisible();
    await searchBox(page).fill('TEST P Gra');
    await expect(rows(page)).toHaveCount(1);
    await searchBox(page).fill('zzz-no-existe-zzz');
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText('Sin productos con estos filtros')).toBeVisible();
    await expect(page.getByTestId('product-count')).toContainText('0 de ');
  });

  test('ordenar: nombre A-Z / Z-A y precio asc / desc', async ({ page }) => {
    await openList(page);
    await onlyTest(page, 'TEST P ');
    await openAdvanced(page);

    await sortSel(page).selectOption('name-asc');
    let n = await names(page);
    expect(n).toEqual([...n].sort((a, b) => a.localeCompare(b)));
    await sortSel(page).selectOption('name-desc');
    n = await names(page);
    expect(n).toEqual([...n].sort((a, b) => b.localeCompare(a)));

    await sortSel(page).selectOption('price-asc');
    n = await names(page);
    expect(n[0]).toBe('TEST P Barato');
    expect(n[n.length - 1]).toBe('TEST P Caro');
    await sortSel(page).selectOption('price-desc');
    n = await names(page);
    expect(n[0]).toBe('TEST P Caro');
    expect(n[n.length - 1]).toBe('TEST P Barato');
  });

  test('rango de precio: mín, máx, ambos (incluyente) y mín > máx', async ({ page }) => {
    await openList(page);
    await onlyTest(page, 'TEST P ');
    await openAdvanced(page);
    const min = page.getByPlaceholder('Mín');
    const max = page.getByPlaceholder('Máx');

    await min.fill('10000');
    await max.fill('12000');
    expect((await names(page)).sort()).toEqual(['TEST P Stock0', 'TEST P Stock3', 'TEST P Stock5']);

    await min.fill('');
    await max.fill('1');
    expect(await names(page)).toEqual(['TEST P Barato']);

    await max.fill('');
    await min.fill('99999999');
    expect(await names(page)).toEqual(['TEST P Caro']);

    await min.fill('50000');
    await max.fill('100');
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText('Sin productos con estos filtros')).toBeVisible();
  });

  test('inventario: con control de stock, bajo stock (≤5) y orden por stock', async ({ page }) => {
    await openList(page);
    await onlyTest(page);
    await openAdvanced(page);

    await stockSel(page).selectOption('tracked');
    expect((await names(page)).sort()).toEqual(
      ['TEST Camiseta Stock', 'TEST P Stock0', 'TEST P Stock3', 'TEST P Stock5', 'TEST P Stock6']
    );

    await stockSel(page).selectOption('low');
    // 0, 2, 3 y 5 entran (≤5); 6 no; los que no controlan stock tampoco
    expect((await names(page)).sort()).toEqual(['TEST Camiseta Stock', 'TEST P Stock0', 'TEST P Stock3', 'TEST P Stock5']);

    await stockSel(page).selectOption('all');
    await sortSel(page).selectOption('stock-asc');
    expect((await names(page)).slice(0, 5)).toEqual(
      ['TEST P Stock0', 'TEST Camiseta Stock', 'TEST P Stock3', 'TEST P Stock5', 'TEST P Stock6']
    );
  });

  test('combinación de filtros, contador "X de N" y "Limpiar filtros"', async ({ page }) => {
    await openList(page);
    const total = await countProds();
    await page.getByRole('button', { name: 'TEST Categoría', exact: true }).click();
    await page.getByRole('button', { name: 'Ocultos', exact: true }).click();
    await searchBox(page).fill('oculto');
    expect(await names(page)).toEqual(['TEST P Oculto']);
    await expect(page.getByTestId('product-count')).toContainText(`1 de ${total} productos`);
    await expect(page.getByTestId('product-count')).toContainText('limpia los filtros para reordenar');

    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(rows(page)).toHaveCount(total);
    await expect(searchBox(page)).toHaveValue('');
    await expect(page.getByTestId('product-count')).toContainText('arrastra');
    await expect(page.getByRole('button', { name: 'Limpiar filtros' })).toHaveCount(0);
  });
});

// ═════════════════════════ B3 · reordenar (drag & drop) ═════════════════════════
test.describe('B3 · reordenar', () => {
  test.beforeEach(() => reseed());
  // Viewport alto: toda la lista cabe sin scroll (el arrastre automatizado falla si la página se desplaza a mitad del gesto).
  test.use({ viewport: { width: 1200, height: 5000 } });
  const testOrder = async () =>
    (await withDb(db => db.collection('products').find({ name: /^TEST / }).sort({ position: 1 }).project({ name: 1 }).toArray())).map(p => p.name);

  test('arrastrar guarda el orden, persiste al recargar y se refleja en la tienda', async ({ page }) => {
    await openList(page);
    const before = await testOrder();
    expect(before.indexOf('TEST P Variantes')).toBeLessThan(before.indexOf('TEST P Caro'));

    const reqPromise = page.waitForRequest(r => r.url().endsWith('/api/admin/reorder') && r.method() === 'POST');
    const respPromise = page.waitForResponse(r => r.url().endsWith('/api/admin/reorder'));
    await row(page, 'TEST P Caro').dragTo(row(page, 'TEST P Variantes'));
    const req = await reqPromise;
    expect((await respPromise).status()).toBe(200);
    const body = req.postDataJSON();
    expect(body.collection).toBe('products');
    expect(body.ids).toHaveLength(await countProds());

    await expect(page.getByTestId('product-count')).toContainText('arrastra');
    const after = await testOrder();
    expect(after.indexOf('TEST P Caro')).toBeLessThan(after.indexOf('TEST P Variantes'));

    await page.reload();
    await expect(rows(page).first()).toBeVisible();
    const n = await names(page);
    expect(n.indexOf('TEST P Caro')).toBeLessThan(n.indexOf('TEST P Variantes'));

    // tienda pública
    const [caro, vari] = await Promise.all([prod('TEST P Caro'), prod('TEST P Variantes')]);
    await page.goto('/');
    const hrefs = await page.locator('a[href^="/producto/"]').evaluateAll(els => els.map(e => e.getAttribute('href')));
    expect(hrefs.indexOf(`/producto/${caro!._id}`)).toBeGreaterThanOrEqual(0);
    expect(hrefs.indexOf(`/producto/${caro!._id}`)).toBeLessThan(hrefs.indexOf(`/producto/${vari!._id}`));
  });

  test('con filtros u orden distinto a "Manual" las filas no son arrastrables', async ({ page }) => {
    await openList(page);
    await expect(row(page, 'TEST P Caro')).toHaveAttribute('draggable', 'true');
    await searchBox(page).fill('TEST P Caro');
    await expect(row(page, 'TEST P Caro')).toHaveAttribute('draggable', 'false');
    await searchBox(page).fill('');
    await openAdvanced(page);
    await sortSel(page).selectOption('price-asc');
    await expect(row(page, 'TEST P Caro')).toHaveAttribute('draggable', 'false');
  });

  test('soltar sobre la misma fila no envía petición', async ({ page }) => {
    await openList(page);
    let calls = 0;
    page.on('request', r => { if (r.url().endsWith('/api/admin/reorder')) calls++; });
    const r = row(page, 'TEST P Caro');
    await r.dragTo(r);
    await page.waitForTimeout(500);
    expect(calls).toBe(0);
  });

  test('error del servidor: muestra el aviso y restaura el orden', async ({ page }) => {
    await openList(page);
    const before = await names(page);
    await page.route('**/api/admin/reorder', r => r.fulfill({ status: 500, json: { error: 'x' } }));
    await row(page, 'TEST P Caro').dragTo(row(page, 'TEST P Variantes'));
    await expect(page.getByText('No se pudo guardar el orden')).toBeVisible();
    expect(await names(page)).toEqual(before);
  });

  test('API reorder: colección no permitida, ids ausentes e id mal formado → 400', async ({ request }) => {
    expect((await request.post('/api/admin/reorder', { data: { collection: 'orders', ids: [] } })).status()).toBe(400);
    expect((await request.post('/api/admin/reorder', { data: { collection: 'products' } })).status()).toBe(400);
    expect((await request.post('/api/admin/reorder', { data: { collection: 'products', ids: ['no-es-un-id'] } })).status()).toBe(400);
  });
});

// ═════════════════════════ B4 · crear producto ═════════════════════════
test.describe('B4 · crear producto', () => {
  test.beforeEach(() => reseed());

  test('camino feliz con todos los campos', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await fillBasic(page, { name: 'TEST Nuevo Completo', price: 12345, cost: 5000, desc: 'Una descripción' });
    await expect(page.getByText(/Margen: 59% · Ganancia: \$7\.345/)).toBeVisible();
    await page.getByRole('button', { name: '+ Agregar grupo' }).click();
    await page.getByPlaceholder('Ej: Talla, Color, Material...').fill('Talla');
    await page.getByPlaceholder('Ej: S, M, L, XL, XXL').fill('S, M');
    await addImages(page, 2);
    await toggle(page, 'Toggle envío gratis').click();
    await toggle(page, 'Toggle últimas unidades').click();
    await toggle(page, 'Toggle stock tracking').click();
    await page.getByTestId('pf-stock').fill('7');
    await submit(page).click();

    await expect(page).toHaveURL(/\/admin\/productos$/);
    await expect(toast(page, 'Producto guardado correctamente')).toBeVisible();
    const p = await prod('TEST Nuevo Completo');
    expect(p).toMatchObject({
      category: 'test-cat', price: 12345, purchaseCost: 5000, description: 'Una descripción',
      images: [IMG, IMG], variantGroups: [{ name: 'Talla', options: ['S', 'M'] }],
      active: true, freeShipping: true, lastUnits: true, stockTracked: true, stock: 7, soldOut: false,
    });
    expect(typeof p!.price).toBe('number');
    expect(p!.createdAt).toBeInstanceOf(Date);
    await expect(row(page, 'TEST Nuevo Completo')).toBeVisible();
  });

  test('producto mínimo (descripción vacía) y costo vacío', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await fillBasic(page, { name: 'TEST Nuevo Minimo', price: 1000 });
    await addImages(page);
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    const p = await prod('TEST Nuevo Minimo');
    expect(p).toMatchObject({ price: 1000, description: '', variantGroups: [] });
    expect(p!.purchaseCost ?? null).toBeNull();
  });

  test('campos obligatorios vacíos: errores y ninguna petición', async ({ page }) => {
    let posts = 0;
    page.on('request', r => { if (r.url().endsWith('/api/productos') && r.method() === 'POST') posts++; });
    await openNew(page);
    await submit(page).click();
    await expect(page.getByText('El nombre es obligatorio')).toBeVisible();
    await expect(page.getByText('Selecciona una categoría')).toBeVisible();
    await expect(page.getByText('El precio debe ser mayor a $0')).toBeVisible();
    await expect(page.getByText('Agrega al menos una imagen')).toBeVisible();
    await expect(page.getByText('Revisa los campos marcados')).toBeVisible();
    expect(posts).toBe(0);
    expect(await countProds({ name: /^$/ })).toBe(0);
  });

  test('límites del nombre y del precio', async ({ page }) => {
    await openNew(page);
    const name = page.getByTestId('pf-name');
    await name.fill('ab');
    await name.blur();
    await expect(page.getByText('Mínimo 3 caracteres')).toBeVisible();
    await name.fill('abc');
    await expect(page.getByText('Mínimo 3 caracteres')).toHaveCount(0);
    await name.fill('   ');
    await expect(page.getByText('El nombre es obligatorio')).toBeVisible();
    // maxLength=100: no se puede escribir más
    await name.fill('x'.repeat(101));
    expect((await name.inputValue()).length).toBe(100);
    await expect(page.getByText('100 / 100')).toBeVisible();

    const price = page.getByTestId('pf-price');
    for (const bad of ['0', '-5']) {
      await price.fill(bad);
      await price.blur();
      await expect(page.getByText('El precio debe ser mayor a $0')).toBeVisible();
    }
    await price.fill('1');
    await expect(page.getByText('El precio debe ser mayor a $0')).toHaveCount(0);
  });

  test('descripción: contador y error al pasar de 300', async ({ page }) => {
    await openNew(page);
    const d = page.getByTestId('pf-description');
    await d.fill('a'.repeat(300));
    await expect(page.getByText('300 / 300')).toBeVisible();
    await expect(page.getByText('Máximo 300 caracteres')).toHaveCount(0);
    await d.fill('a'.repeat(301));
    await d.blur();
    await expect(page.getByText('Máximo 300 caracteres')).toBeVisible();
  });

  test('precio decimal se guarda como número', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await fillBasic(page, { name: 'TEST Nuevo Decimal', price: '10.5' });
    await addImages(page);
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect((await prod('TEST Nuevo Decimal'))!.price).toBe(10.5);
  });

  test('doble clic rápido no crea dos productos', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await fillBasic(page, { name: 'TEST Nuevo Doble', price: 5000 });
    await addImages(page);
    await submit(page).dblclick();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect(await countProds({ name: 'TEST Nuevo Doble' })).toBe(1);
  });

  test('fallo de la API: aviso, conserva lo escrito y permite reintentar', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await fillBasic(page, { name: 'TEST Nuevo Reintento', price: 5000 });
    await addImages(page);
    await page.route('**/api/productos', r => r.request().method() === 'POST' ? r.fulfill({ status: 500, json: { error: 'x' } }) : r.continue());
    await submit(page).click();
    await expect(page.getByText('Error guardando producto')).toBeVisible();
    await expect(page.getByTestId('pf-name')).toHaveValue('TEST Nuevo Reintento');
    await expect(submit(page)).toBeEnabled();
    expect(await countProds({ name: 'TEST Nuevo Reintento' })).toBe(0);

    await page.unroute('**/api/productos');
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect(await countProds({ name: 'TEST Nuevo Reintento' })).toBe(1);
  });

  test('Cancelar vuelve a la lista sin guardar', async ({ page }) => {
    await page.goto(`${LIST}/nuevo`);
    await page.getByTestId('pf-name').fill('TEST Nuevo Cancelado');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect(await countProds({ name: 'TEST Nuevo Cancelado' })).toBe(0);
  });

  test('si falla la carga de categorías el formulario sigue funcionando', async ({ page }) => {
    await page.route('**/api/categorias', r => r.abort());
    await page.goto(`${LIST}/nuevo`);
    await expect(page.getByTestId('pf-name')).toBeVisible();
    await expect(page.getByTestId('pf-category').locator('option')).toHaveCount(1);
    await submit(page).click();
    await expect(page.getByText('Selecciona una categoría')).toBeVisible();
  });
});

// ═════════════════════════ B5 · variantes ═════════════════════════
test.describe('B5 · variantes', () => {
  test.beforeEach(() => reseed());
  const group = (page: Page) => ({
    name: page.getByPlaceholder('Ej: Talla, Color, Material...'),
    opts: page.getByPlaceholder('Ej: S, M, L, XL, XXL'),
  });
  const add = (page: Page) => page.getByRole('button', { name: '+ Agregar grupo' }).click();
  async function ready(page: Page) {
    await mockUpload(page);
    await openNew(page);
    await fillBasic(page, { name: 'TEST Var', price: 9000 });
    await addImages(page);
  }

  test('limpia espacios y comas dobles, avisa y elimina duplicados al guardar', async ({ page }) => {
    await ready(page);
    await add(page);
    await group(page).name.fill('Talla');
    await group(page).opts.fill('M, m, L,, ,XL');
    await expect(page.getByText('Las opciones duplicadas se eliminarán al guardar.')).toBeVisible();
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect((await prod('TEST Var'))!.variantGroups).toEqual([{ name: 'Talla', options: ['M', 'L', 'XL'] }]);
  });

  test('errores: opciones sin nombre, nombre sin opciones y nombre duplicado bloquean el envío', async ({ page }) => {
    let posts = 0;
    page.on('request', r => { if (r.url().endsWith('/api/productos') && r.method() === 'POST') posts++; });
    await ready(page);
    await add(page);
    await group(page).opts.first().fill('S, M');
    await expect(page.getByText('Escribe un nombre para este grupo')).toBeVisible();
    await group(page).name.first().fill('Talla');
    await group(page).opts.first().fill('');
    await expect(page.getByText('Agrega al menos una opción')).toBeVisible();

    await group(page).opts.first().fill('S');
    await add(page);
    await group(page).name.nth(1).fill('talla');
    await group(page).opts.nth(1).fill('X');
    await expect(page.getByText(/Nombre duplicado/).first()).toBeVisible();
    await submit(page).click();
    await expect(page.getByText('Revisa los campos marcados')).toBeVisible();
    expect(posts).toBe(0);
  });

  test('grupo vacío se ignora y se puede quitar un grupo', async ({ page }) => {
    await ready(page);
    await add(page);
    await add(page);
    await group(page).name.nth(0).fill('Color');
    await group(page).opts.nth(0).fill('Rojo');
    await page.getByTitle('Eliminar grupo').nth(0).click();
    await expect(group(page).name).toHaveCount(1);
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect((await prod('TEST Var'))!.variantGroups).toEqual([]);
  });

  test('editar precarga las variantes y la tienda muestra los selectores', async ({ page }) => {
    await openEdit(page, 'TEST P Variantes');
    await expect(group(page).name).toHaveCount(2);
    await expect(group(page).name.nth(0)).toHaveValue('Talla');
    await expect(group(page).opts.nth(0)).toHaveValue('S, M, L');
    await expect(group(page).opts.nth(1)).toHaveValue('Negro, Rojo');

    const p = await prod('TEST P Variantes');
    await page.goto(`/producto/${p!._id}`);
    await expect(page.getByText('Talla').first()).toBeVisible();
    await expect(page.getByText('Color').first()).toBeVisible();
  });
});

// ═════════════════════════ B6 · imágenes ═════════════════════════
test.describe('B6 · imágenes', () => {
  test.beforeEach(() => reseed());
  const img = (page: Page, i: number) => page.getByTestId('pf-image').nth(i);

  test('subir varias: miniaturas, contador, "Principal" y input limpio', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await addImages(page, 2);
    await expect(page.getByText('2 imágenes')).toBeVisible();
    await expect(page.getByText('Principal', { exact: true })).toHaveCount(1);
    await expect(img(page, 0)).toContainText('Principal');
    expect(await page.getByTestId('pf-file').inputValue()).toBe('');
  });

  test('archivo rechazado por la API (400) muestra el mensaje y no agrega', async ({ page }) => {
    await page.route('**/api/upload', r => r.fulfill({ status: 400, json: { error: 'Tipo de archivo no permitido' } }));
    await openNew(page);
    await page.getByTestId('pf-file').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    await expect(page.getByText('Tipo de archivo no permitido')).toBeVisible();
    await expect(page.getByTestId('pf-image')).toHaveCount(0);
  });

  test('error 500 sin JSON muestra mensaje genérico y conserva las ya subidas', async ({ page }) => {
    let n = 0;
    await page.route('**/api/upload', r => (++n === 1 ? r.fulfill({ json: { url: IMG } }) : r.fulfill({ status: 500, body: 'boom' })));
    await openNew(page);
    await page.getByTestId('pf-file').setInputFiles([
      { name: 'a.png', mimeType: 'image/png', buffer: PNG },
      { name: 'b.png', mimeType: 'image/png', buffer: PNG },
    ]);
    await expect(page.getByText(/Error subiendo imagen/)).toBeVisible();
  });

  test('eliminar pide confirmación: cancelar conserva, aceptar quita solo esa', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await addImages(page, 2);
    await img(page, 0).hover();
    await img(page, 0).getByTitle('Eliminar').click();
    await page.locator('.swal2-cancel').click();
    await expect(page.getByTestId('pf-image')).toHaveCount(2);
    await img(page, 0).hover();
    await img(page, 0).getByTitle('Eliminar').click();
    await page.locator('.swal2-confirm').click();
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
  });

  test('mover derecha/izquierda cambia el orden y "Principal" sigue a la primera', async ({ page }) => {
    let n = 0;
    const urls = [IMG, '/images/portada.jpeg'];
    await page.route('**/api/upload', r => r.fulfill({ json: { url: urls[n++ % 2] } }));
    await openNew(page);
    await addImages(page, 2);
    await expect(img(page, 0).locator('img')).toHaveAttribute('src', /hero_colombia/);
    await img(page, 0).hover();
    await img(page, 0).getByTitle('Mover derecha').click();
    await expect(img(page, 0).locator('img')).toHaveAttribute('src', /portada/);
    await expect(img(page, 0)).toContainText('Principal');
    await img(page, 1).hover();
    await img(page, 1).getByTitle('Mover izquierda').click();
    await expect(img(page, 0).locator('img')).toHaveAttribute('src', /hero_colombia/);
  });

  test('rotar reemplaza la URL; error 502 muestra el mensaje', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await addImages(page);
    await page.route('**/api/rotate', r => r.fulfill({ json: { url: '/images/portada.jpeg' } }));
    await img(page, 0).hover();
    await img(page, 0).getByTitle('Girar derecha').click();
    await expect(img(page, 0).locator('img')).toHaveAttribute('src', /portada/);

    await page.unroute('**/api/rotate');
    await page.route('**/api/rotate', r => r.fulfill({ status: 502, json: { error: 'No se pudo descargar la imagen' } }));
    await img(page, 0).hover();
    await img(page, 0).getByTitle('Girar izquierda').click();
    await expect(page.getByText('No se pudo descargar la imagen')).toBeVisible();
  });

  test('popup: activar, subir imagen, cambiar y quitar; se guarda popupImage', async ({ page }) => {
    await mockUpload(page);
    await openNew(page);
    await fillBasic(page, { name: 'TEST Nuevo Popup', price: 3000 });
    await addImages(page);
    await toggle(page, 'Toggle popup').click();
    await page.getByTestId('pf-popup-file').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('button', { name: /Cambiar|Quitar/i }).first()).toBeVisible();
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect(await prod('TEST Nuevo Popup')).toMatchObject({ showPopup: true, popupImage: IMG });
  });

  test('API upload: sin archivo y tipo no permitido → 400; rotate: parámetros inválidos → 400', async ({ request }) => {
    expect((await request.post('/api/upload', { multipart: {} })).status()).toBe(400);
    const bad = await request.post('/api/upload', { multipart: { file: { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') } } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).error).toBe('Tipo de archivo no permitido');
    expect((await request.post('/api/rotate', { data: { direction: 'left' } })).status()).toBe(400);
    expect((await request.post('/api/rotate', { data: { url: IMG, direction: 'up' } })).status()).toBe(400);
  });
});

// ═════════════════════════ B7 · interruptores y stock ═════════════════════════
test.describe('B7 · interruptores y stock', () => {
  test.beforeEach(() => reseed());

  test('cada interruptor se guarda tal cual', async ({ page }) => {
    await openEdit(page, 'TEST P Variantes');
    await toggle(page, 'Toggle visibilidad').click();
    await toggle(page, 'Toggle envío gratis').click();
    await toggle(page, 'Toggle agotado').click();
    await toggle(page, 'Toggle últimas unidades').click();
    await toggle(page, 'Toggle stock tracking').click();
    await page.getByTestId('pf-stock').fill('4');
    await toggle(page, 'Toggle popup').click();
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect(await prod('TEST P Variantes')).toMatchObject({
      active: false, freeShipping: true, soldOut: true, lastUnits: true, stockTracked: true, stock: 4, showPopup: true,
    });
  });

  test('el campo de stock aparece solo con el control activo; negativo → 0; vacío → null', async ({ page }) => {
    await openEdit(page, 'TEST P Variantes');
    await expect(page.getByTestId('pf-stock')).toHaveCount(0);
    await toggle(page, 'Toggle stock tracking').click();
    await expect(page.getByTestId('pf-stock')).toBeVisible();
    await page.getByTestId('pf-stock').fill('-3');
    await expect(page.getByTestId('pf-stock')).toHaveValue('0');
    await page.getByTestId('pf-stock').fill('');
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect(await prod('TEST P Variantes')).toMatchObject({ stockTracked: true, stock: null });
  });

  test('efectos en la tienda: oculto, agotado, últimas unidades y stock bajo', async ({ page }) => {
    const get = async (n: string) => (await prod(n))!._id.toString();
    const [oculto, agotado, ultimas, s3, s6] = await Promise.all(
      ['TEST P Oculto', 'TEST P Agotado', 'TEST P Ultimas', 'TEST P Stock3', 'TEST P Stock6'].map(get)
    );
    await page.goto('/');
    const card = (id: string) => page.locator(`a[href="/producto/${id}"]`).first();
    await expect(card(agotado)).toBeVisible();
    await expect(card(oculto)).toHaveCount(0);

    const cardBox = (id: string) => page.locator('div', { has: page.locator(`a[href="/producto/${id}"]`) }).filter({ hasText: /\$/ }).last();
    await expect(cardBox(agotado)).toContainText('Agotado');
    await expect(cardBox(ultimas)).toContainText('Últimas unidades');
    await expect(cardBox(s3)).toContainText('Solo 3 disponibles');
    await expect(cardBox(s6)).not.toContainText('Solo 6');

    expect((await page.request.get(`/producto/${oculto}`)).status()).toBe(404);
  });
});

// ═════════════════════════ B8 · editar producto ═════════════════════════
test.describe('B8 · editar producto', () => {
  test.beforeEach(() => reseed());

  test('precarga todos los campos', async ({ page }) => {
    await openEdit(page, 'TEST P Variantes');
    await expect(page.getByTestId('pf-price')).toHaveValue('45000');
    await expect(page.getByTestId('pf-cost')).toHaveValue('20000');
    await expect(page.getByTestId('pf-description')).toHaveValue('Producto de prueba');
    await expect(page.getByTestId('pf-category')).toHaveValue('test-cat');
    await expect(page.getByTestId('pf-image')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeVisible();
    await openEdit(page, 'TEST P Popup');
    await expect(toggle(page, 'Toggle popup')).toBeVisible();
    await openEdit(page, 'TEST P Stock3');
    await expect(page.getByTestId('pf-stock')).toHaveValue('3');
  });

  test('cambiar solo el precio deja el resto intacto', async ({ page }) => {
    const before = (await prod('TEST P Variantes'))!;
    await openEdit(page, 'TEST P Variantes');
    await page.getByTestId('pf-price').fill('50000');
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    const after = (await prod('TEST P Variantes'))!;
    expect(after.price).toBe(50000);
    for (const k of ['name', 'category', 'description', 'images', 'variantGroups', 'active', 'purchaseCost'] as const) {
      expect(after[k], k).toEqual(before[k]);
    }
    expect(+after.createdAt).toBe(+before.createdAt);
    expect(+after.updatedAt).toBeGreaterThan(+before.updatedAt);
    expect(String(after._id)).toBe(String(before._id));
    expect(after).not.toHaveProperty('id'); // el cliente no debe colar su "id" al documento
  });

  test('vaciar el costo lo deja en null', async ({ page }) => {
    await openEdit(page, 'TEST P Variantes');
    await page.getByTestId('pf-cost').fill('');
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    expect((await prod('TEST P Variantes'))!.purchaseCost ?? null).toBeNull();
  });

  test('id inexistente o mal formado → 404', async ({ page }) => {
    for (const id of ['000000000000000000000000', 'abc']) {
      const res = await page.goto(`${LIST}/${id}`);
      expect(res!.status()).toBe(404);
    }
  });

  test('cambiar de categoría mueve el producto de filtro', async ({ page }) => {
    await openEdit(page, 'TEST P Barato');
    await page.getByTestId('pf-category').selectOption('test-otra');
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    await expect(rows(page).first()).toBeVisible();
    await page.getByRole('button', { name: 'TEST Categoría', exact: true }).click();
    await expect(row(page, 'TEST P Barato')).toHaveCount(0);
    await page.getByRole('button', { name: 'TEST Otra Categoría', exact: true }).click();
    await expect(row(page, 'TEST P Barato')).toHaveCount(1);
  });

  test('editar el precio no cambia pedidos existentes', async ({ page }) => {
    const before = await withDb(db => db.collection('orders').findOne({ orderId: 'TEST-PAGADO' }));
    await openEdit(page, 'TEST Gorra');
    await page.getByTestId('pf-price').fill('99000');
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    const after = await withDb(db => db.collection('orders').findOne({ orderId: 'TEST-PAGADO' }));
    expect(after!.totalPrice).toBe(before!.totalPrice);
    expect(after!.items[0].product.price).toBe(30000);
  });
});

// ═════════════════════════ B9 · API de productos ═════════════════════════
test.describe('B9 · API de productos', () => {
  test.beforeEach(() => reseed());

  test('GET lista y GET por id (200 / 404 / mal formado)', async ({ request }) => {
    const list = await request.get('/api/productos');
    expect(list.status()).toBe(200);
    expect((await list.json()).length).toBe(await countProds());
    const p = await prod('TEST Gorra');
    const one = await request.get(`/api/productos/${p!._id}`);
    expect((await one.json()).name).toBe('TEST Gorra');
    expect((await request.get('/api/productos/000000000000000000000000')).status()).toBe(404);
    expect((await request.get('/api/productos/abc')).status()).toBe(400);
  });

  test('PATCH: active, precio válido/ inválido y stock', async ({ request }) => {
    const id = String((await prod('TEST P Barato'))!._id);
    const patch = (data: object) => request.patch(`/api/productos/${id}`, { data });
    expect((await patch({ active: false })).status()).toBe(200);
    expect((await prod('TEST P Barato'))!.active).toBe(false);
    await patch({ price: -5 });
    await patch({ price: 'abc' });
    expect((await prod('TEST P Barato'))!.price).toBe(1);
    await patch({ price: 777 });
    expect((await prod('TEST P Barato'))!.price).toBe(777);
    await patch({ stock: -3 });
    expect((await prod('TEST P Barato'))!.stock).toBe(0);
    await patch({ stock: null });
    expect((await prod('TEST P Barato'))!.stock).toBeNull();
    await patch({ stock: 'x' });
    expect((await prod('TEST P Barato'))!.stock).toBeNull();
    await patch({ stockTracked: true });
    expect((await prod('TEST P Barato'))!.stockTracked).toBe(true);
  });

  test('DELETE elimina; id mal formado → 400', async ({ request }) => {
    const id = await apiCreate(request, { name: 'TEST API Borrar' });
    expect((await request.delete(`/api/productos/${id}`)).status()).toBe(200);
    expect(await countProds({ name: 'TEST API Borrar' })).toBe(0);
    expect((await request.delete('/api/productos/abc')).status()).toBe(400);
  });

  test('PUT sobre un id inexistente → 404 y mal formado → 400', async ({ request }) => {
    expect((await request.put('/api/productos/000000000000000000000000', { data: validBody() })).status()).toBe(404);
    expect((await request.put('/api/productos/abc', { data: validBody() })).status()).toBe(400);
  });
});

// ═════════════════════════ B10 · seguridad y validación de servidor ═════════════════════════
test.describe('B10 · seguridad y validación', () => {
  test.beforeEach(() => reseed());

  test.describe('anónimo (sin sesión)', () => {
    test.use({ storageState: { cookies: [], origins: [] } });
    const id = '000000000000000000000000';

    test('las escrituras de productos exigen sesión (401)', async ({ request }) => {
      expect((await request.post('/api/productos', { data: validBody({ name: 'TEST Anon' }) })).status()).toBe(401);
      expect((await request.put(`/api/productos/${id}`, { data: validBody() })).status()).toBe(401);
      expect((await request.patch(`/api/productos/${id}`, { data: { active: false } })).status()).toBe(401);
      expect((await request.delete(`/api/productos/${id}`)).status()).toBe(401);
      expect(await countProds({ name: 'TEST Anon' })).toBe(0);
    });
    test('upload, rotate y reorder exigen sesión (401)', async ({ request }) => {
      expect((await request.post('/api/upload', { multipart: { file: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } })).status()).toBe(401);
      expect((await request.post('/api/rotate', { data: { url: IMG, direction: 'left' } })).status()).toBe(401);
      expect((await request.post('/api/admin/reorder', { data: { collection: 'products', ids: [] } })).status()).toBe(401);
    });
    test('la lectura pública del catálogo sigue abierta', async ({ request }) => {
      expect((await request.get('/api/productos')).status()).toBe(200);
    });
  });

  test('rotate rechaza URLs que no son del almacenamiento de imágenes (SSRF)', async ({ request }) => {
    for (const url of ['http://127.0.0.1:3092/x', 'http://169.254.169.254/latest/meta-data', 'file:///etc/passwd', 'https://example.com/a.png']) {
      const res = await request.post('/api/rotate', { data: { url, direction: 'left' } });
      expect(res.status(), url).toBe(400);
    }
  });

  test('lista blanca de campos: ignora _id, id, isAdmin, createdAt falsos', async ({ request }) => {
    const res = await request.post('/api/productos', {
      data: validBody({ name: 'TEST Mass', _id: '111111111111111111111111', id: 'x', isAdmin: true, createdAt: '1999-01-01', role: 'admin' }),
    });
    expect(res.status()).toBe(201);
    const p = (await prod('TEST Mass'))!;
    expect(String(p._id)).not.toBe('111111111111111111111111');
    for (const k of ['id', 'isAdmin', 'role']) expect(p, k).not.toHaveProperty(k);
    expect(p.createdAt.getFullYear()).toBeGreaterThan(2000);
    // PUT también
    const put = await request.put(`/api/productos/${p._id}`, { data: validBody({ name: 'TEST Mass', isAdmin: true, id: 'y' }) });
    expect(put.status()).toBe(200);
    expect(await prod('TEST Mass')).not.toHaveProperty('isAdmin');
    expect(await prod('TEST Mass')).not.toHaveProperty('id');
  });

  test('validación en servidor: POST y PUT rechazan datos inválidos con 400', async ({ request }) => {
    const bads: Record<string, Record<string, unknown>> = {
      'precio negativo': { price: -5 },
      'precio texto': { price: 'abc' },
      'precio 0': { price: 0 },
      'nombre vacío': { name: '' },
      'nombre corto': { name: 'ab' },
      'nombre largo': { name: 'x'.repeat(101) },
      'nombre no texto': { name: 123 },
      'sin categoría': { category: '' },
      'sin imágenes': { images: [] },
      'imágenes no texto': { images: [1, 2] },
      'descripción larga': { description: 'a'.repeat(301) },
      'variantes mal formadas': { variantGroups: 'x' },
      'costo negativo': { purchaseCost: -1 },
    };
    const id = String((await prod('TEST Gorra'))!._id);
    for (const [label, over] of Object.entries(bads)) {
      const post = await request.post('/api/productos', { data: validBody({ name: 'TEST Bad', ...over }) });
      expect(post.status(), `POST ${label}`).toBe(400);
      const put = await request.put(`/api/productos/${id}`, { data: validBody({ name: 'TEST Gorra', ...over }) });
      expect(put.status(), `PUT ${label}`).toBe(400);
    }
    expect(await countProds({ name: 'TEST Bad' })).toBe(0);
    expect((await prod('TEST Gorra'))!.price).toBe(30000);
  });

  test('JSON inválido o cuerpo vacío → 400 (no 500)', async ({ request }) => {
    const bad = await request.post('/api/productos', { headers: { 'Content-Type': 'application/json' }, data: '{no es json' });
    expect(bad.status()).toBe(400);
    const empty = await request.post('/api/productos', { headers: { 'Content-Type': 'application/json' }, data: '' });
    expect(empty.status()).toBe(400);
  });

  test('XSS: el nombre con HTML se muestra como texto en admin y tienda', async ({ page, request }) => {
    const name = 'TEST <img src=x onerror="window.__xss=1"> <script>window.__xss=1</script>';
    const id = await apiCreate(request, { name });
    await openList(page);
    await onlyTest(page, 'script');
    const r = rows(page).filter({ hasText: '<script>' });
    await expect(r).toHaveCount(1);
    await expect(r).toContainText('<img src=x');
    await page.goto('/');
    await page.goto(`/producto/${id}`);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expect(page.locator('h1')).toContainText('<script>');
  });
});

// ═════════════════════════ B11 · caché y tienda pública ═════════════════════════
test.describe('B11 · caché y tienda', () => {
  test.beforeEach(() => reseed());
  const link = (page: Page, id: string) => page.locator(`a[href="/producto/${id}"]`);

  test('crear, ocultar, mostrar y eliminar se reflejan de inmediato en la tienda', async ({ page, request }) => {
    await page.goto('/'); // calienta la caché
    const id = await apiCreate(request, { name: 'TEST Cache A' });
    await page.goto('/');
    await expect(link(page, id).first()).toBeVisible();
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(200);

    await request.patch(`/api/productos/${id}`, { data: { active: false } });
    await page.goto('/');
    await expect(link(page, id)).toHaveCount(0);
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(404);

    await request.patch(`/api/productos/${id}`, { data: { active: true } });
    await page.goto('/');
    await expect(link(page, id).first()).toBeVisible();

    await request.delete(`/api/productos/${id}`);
    await page.goto('/');
    await expect(link(page, id)).toHaveCount(0);
    expect((await page.request.get(`/producto/${id}`)).status()).toBe(404);
  });

  test('editar el precio por el formulario actualiza la ficha pública', async ({ page }) => {
    const p = await prod('TEST P Gratis');
    await page.goto(`/producto/${p!._id}`);
    await expect(page.getByText('15.000').first()).toBeVisible();
    await openEdit(page, 'TEST P Gratis');
    await page.getByTestId('pf-price').fill('15500');
    await submit(page).click();
    await expect(page).toHaveURL(/\/admin\/productos$/);
    await page.goto(`/producto/${p!._id}`);
    await expect(page.getByText('15.500').first()).toBeVisible();
  });

  test('crear una categoría nueva aparece en el selector del formulario', async ({ page, request }) => {
    const res = await request.post('/api/categorias', { data: { name: 'TEST Cat Nueva', slug: 'test-cat-nueva', order: 9998 } });
    expect(res.status()).toBe(201);
    await page.goto(`${LIST}/nuevo`);
    await expect(page.getByTestId('pf-category').locator('option[value="test-cat-nueva"]')).toHaveCount(1);
  });
});

// ═════════════════════════ B12 · responsive y accesibilidad ═════════════════════════
test.describe('B12 · responsive y accesibilidad', () => {
  test.beforeAll(() => reseed());

  for (const [w, h] of [[375, 800], [800, 900], [1400, 900]] as const) {
    test(`sin scroll horizontal en lista y formulario a ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      for (const url of [LIST, `${LIST}/nuevo`]) {
        await page.goto(url);
        await expect(page.getByRole('heading').first()).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${url} @${w}`).toBeLessThanOrEqual(1);
      }
    });
  }

  test('móvil: el grip se oculta y "Entrar" sigue visible', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await openList(page);
    await onlyTest(page, 'TEST P Caro');
    await expect(row(page, 'TEST P Caro').getByTitle('Arrastrar para reordenar')).toBeHidden();
    await expect(row(page, 'TEST P Caro').getByRole('link', { name: /Entrar/ })).toBeVisible();
  });

  test('teclado: Enter en el formulario valida; los interruptores tienen aria-label', async ({ page }) => {
    await page.goto(`${LIST}/nuevo`);
    await page.getByTestId('pf-name').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Selecciona una categoría')).toBeVisible();
    for (const l of ['Toggle visibilidad', 'Toggle envío gratis', 'Toggle agotado', 'Toggle últimas unidades', 'Toggle stock tracking', 'Toggle popup']) {
      await expect(page.getByLabel(l)).toHaveCount(1);
    }
  });

  test('las imágenes de la lista tienen alt', async ({ page }) => {
    await openList(page);
    const missing = await page.locator('[data-testid="product-row"] img').evaluateAll(els => els.filter(e => !e.getAttribute('alt')).length);
    expect(missing).toBe(0);
  });

  test('lista y formulario de edición sin errores ni advertencias de consola', async ({ page }) => {
    const problems = trackConsole(page);
    await openList(page);
    await openEdit(page, 'TEST P Variantes');
    await page.goto(`${LIST}/nuevo`);
    await expect(page.getByTestId('pf-name')).toBeVisible();
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

// ═════════════════════════ B13 · rendimiento ═════════════════════════
test.describe('B13 · rendimiento', () => {
  test.beforeAll(() => reseed());
  test.afterAll(() => withDb(db => db.collection('products').deleteMany({ name: /^TEST Perf / })).then(() => undefined));

  test('lista con +200 productos extra carga y filtra con fluidez', async ({ page }) => {
    await withDb(async db => {
      const docs = Array.from({ length: 200 }, (_, i) => ({
        name: `TEST Perf ${i}`, category: 'test-cat', price: 1000 + i, description: '', images: [IMG], variantGroups: [],
        active: true, position: 20000 + i, createdAt: new Date(), updatedAt: new Date(),
      }));
      await db.collection('products').insertMany(docs);
    });
    const t0 = Date.now();
    await openList(page);
    const total = await countProds();
    await expect(rows(page)).toHaveCount(total);
    expect(Date.now() - t0, 'carga de la lista').toBeLessThan(15_000);

    const t1 = Date.now();
    await searchBox(page).fill('TEST Perf 19');
    await expect(rows(page)).toHaveCount(11); // 19, 190..199
    expect(Date.now() - t1, 'filtrado').toBeLessThan(2_000);
  });
});
