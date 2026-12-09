import { test, expect, Page } from '@playwright/test';
import { reseed, withDb } from './helpers';

// El carrito debe cobrar el envío por ciudad, salvo cuando TODOS los productos del carrito tienen "envío gratis".

const digits = (t: string | null) => Number((t ?? '').replace(/\D/g, ''));

async function productDoc(name: string) {
  const p = await withDb(db => db.collection('products').findOne({ name }));
  return { id: String(p!._id), name: p!.name, category: p!.category, price: p!.price, description: p!.description ?? '', images: p!.images ?? [], variantGroups: p!.variantGroups ?? [], freeShipping: p!.freeShipping === true, active: true };
}

/** Deja el carrito del navegador con esos productos (como lo guarda la tienda) y abre /carrito. */
async function openCart(page: Page, items: { name: string; qty?: number; snapshotFree?: boolean }[]) {
  const cart = [];
  for (const it of items) {
    const p = await productDoc(it.name);
    if (it.snapshotFree !== undefined) p.freeShipping = it.snapshotFree; // simula un carrito guardado con datos viejos
    cart.push({ product: p, quantity: it.qty ?? 1, selections: p.variantGroups.length ? { [p.variantGroups[0].name]: p.variantGroups[0].options[0] } : undefined });
  }
  await page.addInitScript(c => localStorage.setItem('maro-creaciones-cart', JSON.stringify(c)), cart);
  await page.goto('/carrito');
  await expect(page.getByText('Total a Pagar')).toBeVisible();
}
const shippingRow = (page: Page) => page.locator('div', { has: page.locator('span', { hasText: /^Envío:$/ }) }).last();
const total = async (page: Page) => digits(await page.getByTestId('cart-total').textContent());
async function pickCity(page: Page, dept = 'Antioquia', city = 'Medellín') {
  await page.locator('select').filter({ has: page.locator('option', { hasText: 'Selecciona un departamento' }) }).selectOption(dept);
  await page.locator('select').filter({ has: page.locator('option', { hasText: 'Selecciona una ciudad' }) }).selectOption(city);
}
const rateFor = async (page: Page, city: string) => {
  const r = await (await page.request.get('/api/shipping-rates')).json();
  return (r.rates[city] ?? r.defaultPrice) as number;
};

test.describe('Carrito · envío gratis', () => {
  test.beforeEach(() => reseed());

  test('solo productos con envío gratis: "Gratis" aun sin elegir ciudad y el total no suma envío', async ({ page }) => {
    await openCart(page, [{ name: 'TEST P Gratis', qty: 2 }]);
    await expect(page.getByTestId('shipping-free')).toHaveText('Gratis');
    expect(await total(page)).toBe(15000 * 2);
    await pickCity(page);
    await expect(page.getByTestId('shipping-free')).toBeVisible();
    expect(await total(page)).toBe(15000 * 2);
  });

  test('producto sin envío gratis: pide ciudad y luego cobra la tarifa de esa ciudad', async ({ page }) => {
    await openCart(page, [{ name: 'TEST Gorra' }]);
    await expect(page.getByText('Selecciona ciudad')).toBeVisible();
    await expect(page.getByTestId('shipping-free')).toHaveCount(0);
    await pickCity(page);
    const rate = await rateFor(page, 'Medellín');
    await expect(page.getByTestId('shipping-price')).toBeVisible();
    expect(digits(await page.getByTestId('shipping-price').textContent())).toBe(rate);
    expect(await total(page)).toBe(30000 + rate);
  });

  test('carrito mixto (uno gratis y otro no): se cobra el envío completo', async ({ page }) => {
    await openCart(page, [{ name: 'TEST P Gratis' }, { name: 'TEST Gorra' }]);
    await pickCity(page);
    const rate = await rateFor(page, 'Medellín');
    await expect(page.getByTestId('shipping-free')).toHaveCount(0);
    expect(await total(page)).toBe(15000 + 30000 + rate);
  });

  test('el dato actual del producto manda sobre el del carrito guardado en el navegador', async ({ page }) => {
    // El carrito guardado dice "no gratis", pero el producto hoy sí es gratis → Gratis
    await openCart(page, [{ name: 'TEST P Gratis', snapshotFree: false }]);
    await expect(page.getByTestId('shipping-free')).toBeVisible();
  });

  test('si el producto ya no tiene envío gratis, un carrito guardado que decía "gratis" ahora cobra', async ({ page }) => {
    await openCart(page, [{ name: 'TEST Gorra', snapshotFree: true }]);
    await pickCity(page);
    const rate = await rateFor(page, 'Medellín');
    await expect(page.getByTestId('shipping-free')).toHaveCount(0);
    expect(await total(page)).toBe(30000 + rate);
  });

  test('al quitar el envío gratis en el admin, el carrito empieza a cobrarlo', async ({ page, request }) => {
    await openCart(page, [{ name: 'TEST P Gratis' }]);
    await expect(page.getByTestId('shipping-free')).toBeVisible();
    const p = await productDoc('TEST P Gratis');
    const full = await (await request.get(`/api/productos/${p.id}`)).json();
    const put = await request.put(`/api/productos/${p.id}`, { data: { ...full, freeShipping: false } });
    expect(put.status()).toBe(200);
    await page.reload();
    await pickCity(page);
    await expect(page.getByTestId('shipping-free')).toHaveCount(0);
    expect(await total(page)).toBe(15000 + (await rateFor(page, 'Medellín')));
  });

  test('carrito vacío no muestra "Gratis"', async ({ page }) => {
    await page.goto('/carrito');
    await expect(page.getByTestId('shipping-free')).toHaveCount(0);
  });
});

// ═════════════ Panel lateral del carrito (el que se abre al añadir un producto) ═════════════
test.describe('Panel del carrito · envío gratis', () => {
  test.beforeEach(() => reseed());

  async function openSidebar(page: Page, items: { name: string; qty?: number; snapshotFree?: boolean }[]) {
    const cart = [];
    for (const it of items) {
      const p = await productDoc(it.name);
      if (it.snapshotFree !== undefined) p.freeShipping = it.snapshotFree;
      cart.push({ product: p, quantity: it.qty ?? 1, selections: p.variantGroups.length ? { [p.variantGroups[0].name]: p.variantGroups[0].options[0] } : undefined });
    }
    await page.addInitScript(c => localStorage.setItem('maro-creaciones-cart', JSON.stringify(c)), cart);
    await page.goto('/');
    await page.getByRole('button', { name: /carrito/i }).first().click();
    await expect(page.getByTestId('sidebar-total')).toBeVisible();
  }
  const sTotal = async (page: Page) => digits(await page.getByTestId('sidebar-total').textContent());
  const sShip = (page: Page) => page.getByTestId('sidebar-shipping');

  test('solo productos con envío gratis: "Gratis" y el total es solo el subtotal', async ({ page }) => {
    await openSidebar(page, [{ name: 'TEST P Gratis', qty: 2 }]);
    await expect(sShip(page)).toHaveText('Gratis');
    expect(await sTotal(page)).toBe(30000);
  });

  test('sin envío gratis: muestra la tarifa estimada y la suma al total', async ({ page }) => {
    await openSidebar(page, [{ name: 'TEST Gorra' }]);
    const rates = await (await page.request.get('/api/shipping-rates')).json();
    await expect(sShip(page)).not.toHaveText('Gratis');
    expect(digits(await sShip(page).textContent())).toBe(rates.defaultPrice);
    expect(await sTotal(page)).toBe(30000 + rates.defaultPrice);
  });

  test('carrito mixto: se cobra el envío', async ({ page }) => {
    await openSidebar(page, [{ name: 'TEST P Gratis' }, { name: 'TEST Gorra' }]);
    const rates = await (await page.request.get('/api/shipping-rates')).json();
    await expect(sShip(page)).not.toHaveText('Gratis');
    expect(await sTotal(page)).toBe(15000 + 30000 + rates.defaultPrice);
  });

  test('un carrito guardado con datos viejos se corrige con el dato actual del producto', async ({ page }) => {
    await openSidebar(page, [{ name: 'TEST P Gratis', snapshotFree: false }]);
    await expect(sShip(page)).toHaveText('Gratis');
  });

  test('el panel y la página /carrito coinciden', async ({ page }) => {
    await openSidebar(page, [{ name: 'TEST P Gratis' }]);
    await expect(sShip(page)).toHaveText('Gratis');
    await page.goto('/carrito');
    await expect(page.getByTestId('shipping-free')).toBeVisible();
  });
});
