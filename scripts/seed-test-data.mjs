// Siembra datos de prueba (prefijo TEST) en la COPIA de la base. Idempotente: borra y recrea solo lo TEST.
// Nunca toca otra base: buildTestEnv() aborta si el nombre no termina en "_test".
//   npm run seed:test
import { MongoClient } from 'mongodb';
import { buildTestEnv } from './test-env.mjs';

const env = buildTestEnv();
const client = await new MongoClient(env.DATABASE_URL, { serverSelectionTimeoutMS: 10_000 }).connect();
const db = client.db();
if (!db.databaseName.endsWith('_test')) throw new Error('Seguridad: base no es de pruebas');

const now = Date.now();
// En pruebas con correo real, todos los pedidos TEST usan la dirección autorizada.
const MAIL = process.env.LIVE_EMAIL_TO || 'test@example.invalid';
const ago = (d, h = 0) => new Date(now - d * 864e5 - h * 36e5);

// Limpieza (solo lo TEST)
await db.collection('orders').deleteMany({ orderId: /^TEST-/ });
// Sin distinguir mayúsculas: las pruebas de nombres duplicados crean variantes en minúsculas
await db.collection('products').deleteMany({ name: /^TEST /i });
await db.collection('categories').deleteMany({ slug: /^test(-|$)/ });

// Productos de prueba
const stockProd = {
  name: 'TEST Camiseta Stock', category: 'test', price: 50000, description: 'Producto de prueba', images: ['/images/hero_colombia.jpg'],
  variantGroups: [{ name: 'Talla', options: ['M'] }], active: true, position: 9999,
  stock: 2, stockTracked: true, soldOut: false, lastUnits: false, freeShipping: false,
  createdAt: new Date(), updatedAt: new Date(),
};
const { insertedId: stockId } = await db.collection('products').insertOne(stockProd);
const plainProd = {
  name: 'TEST Gorra', category: 'test', price: 30000, description: '', images: ['/images/hero_colombia.jpg'],
  variantGroups: [{ name: 'Color', options: ['Negro', 'Rojo'] }], active: true, position: 9998,
  stock: null, stockTracked: false, soldOut: false, freeShipping: false,
  createdAt: new Date(), updatedAt: new Date(),
};
const { insertedId: plainId } = await db.collection('products').insertOne(plainProd);

// Categoría y productos para las pruebas de /admin/productos (posiciones 9000+: quedan al final del orden manual)
await db.collection('categories').insertMany([
  { name: 'TEST Base', slug: 'test', order: 9997, createdAt: new Date(), updatedAt: new Date() },
  { name: 'TEST Categoría', slug: 'test-cat', order: 9999, createdAt: new Date(), updatedAt: new Date() },
  { name: 'TEST Otra Categoría', slug: 'test-otra', order: 10000, createdAt: new Date(), updatedAt: new Date() },
]);
const IMG = '/images/hero_colombia.jpg';
const base = { showPopup: false, popupImage: '', category: 'test-cat', description: 'Producto de prueba', images: [IMG], variantGroups: [], active: true, soldOut: false, freeShipping: false, stockTracked: false, stock: null, lastUnits: false, createdAt: new Date(), updatedAt: new Date() };
const extraProducts = [
  { name: 'TEST P Variantes', price: 45000, purchaseCost: 20000, variantGroups: [{ name: 'Talla', options: ['S', 'M', 'L'] }, { name: 'Color', options: ['Negro', 'Rojo'] }] },
  { name: 'TEST P Oculto', price: 22000, active: false },
  { name: 'TEST P Agotado', price: 33000, soldOut: true },
  { name: 'TEST P Stock0', price: 10000, stockTracked: true, stock: 0 },
  { name: 'TEST P Stock3', price: 11000, stockTracked: true, stock: 3 },
  { name: 'TEST P Stock5', price: 12000, stockTracked: true, stock: 5 },
  { name: 'TEST P Stock6', price: 13000, stockTracked: true, stock: 6 },
  { name: 'TEST P Ultimas', price: 14000, lastUnits: true },
  { name: 'TEST P Gratis', price: 15000, freeShipping: true },
  { name: 'TEST P Popup', price: 16000, showPopup: true, popupImage: IMG },
  { name: 'TEST P SinImagen', price: 17000, images: [] },
  { name: 'TEST P Barato', price: 1 },
  { name: 'TEST P Caro', price: 99999999 },
].map((p, i) => ({ ...base, ...p, position: 9000 + i }));
await db.collection('products').insertMany(extraProducts);

const snap = (p, id) => ({
  id: id.toString(), name: p.name, category: p.category, price: p.price, description: p.description, images: [],
  variantGroups: p.variantGroups, freeShipping: false, soldOut: false, showPopup: false, popupImage: '',
  stock: p.stock, stockTracked: p.stockTracked, lastUnits: false,
});
const stockItem = (q = 1) => ({ product: snap(stockProd, stockId), quantity: q, selections: { Talla: 'M' } });
const plainItem = (q = 1, color = 'Negro') => ({ product: snap(plainProd, plainId), quantity: q, selections: { Color: color } });

const ship = (name, city, dept, phone, email = '') => ({ name, address: `Calle 1 # 2-3 (${city})`, department: dept, city, phone, email });
const mk = (orderId, status, createdAt, items, shippingDetails, extra = {}) => {
  const shippingPrice = 10000;
  return {
    orderId, status, items, shippingDetails, shippingPrice,
    totalPrice: items.reduce((s, i) => s + i.product.price * i.quantity, 0) + shippingPrice,
    paymentMethod: 'Efectivo', salesChannel: 'Whatsapp', notes: '', deleted: false,
    createdAt, updatedAt: createdAt, ...extra,
  };
};

const orders = [
  mk('TEST-NUEVO-A', 'NUEVO PEDIDO', ago(0, 1), [stockItem(1)], ship('Cliente Prueba Uno', 'Medellín', 'Antioquia', '3000000001')),
  mk('TEST-NUEVO-B', 'NUEVO PEDIDO', ago(0, 2), [stockItem(1)], ship('Cliente Prueba Dos', 'Cali', 'Valle del Cauca', '3000000002')),
  mk('TEST-PENDIENTE', 'PAGO PENDIENTE', ago(0, 3), [plainItem(1)], ship('Cliente Pendiente', 'Barranquilla', 'Atlántico', '3000000003'), { paymentMethod: 'BOLD', salesChannel: 'Tienda Online' }),
  mk('TEST-PAGADO', 'CONFIRMADO', ago(1), [plainItem(3, 'Rojo'), plainItem(1, 'Negro')], ship('Cliente Pagado', 'Bogotá', 'Cundinamarca', '3000000004', MAIL), { stockDecremented: true, notes: 'pedido pagado de prueba' }),
  mk('TEST-PREP', 'EN PREPARACIÓN', ago(2), [plainItem(2)], ship('Cliente Preparación', 'Cartagena', 'Bolívar', '3000000005', MAIL), { stockDecremented: true }),
  mk('TEST-ENVIADO', 'ENVIADO', ago(4), [plainItem(1)], ship('Cliente Enviado', 'Pereira', 'Risaralda', '3000000006', MAIL), { trackingNumber: 'GUIA123', carrier: 'Servientrega', stockDecremented: true, notes: 'nota enviada' }),
  mk('TEST-ENTREGADO', 'ENTREGADO', ago(10), [plainItem(1)], ship('Cliente Entregado', 'Cúcuta', 'Norte de Santander', '3000000007'), { stockDecremented: true }),
  mk('TEST-CANCELADO', 'CANCELADO', ago(40), [plainItem(1)], ship('Cliente Cancelado', 'Manizales', 'Caldas', '3000000008')),
  // Pedidos de pago con Bold (pendientes): los usan las pruebas del webhook y de la sincronización
  mk('TEST-BOLD-WEBHOOK', 'PAGO PENDIENTE', ago(0, 6), [stockItem(1)], ship('Prueba Bold Webhook', 'Medellín', 'Antioquia', '3000000011', MAIL), { paymentMethod: 'BOLD', salesChannel: 'Tienda Online' }),
  mk('TEST-BOLD-RECHAZO', 'PAGO PENDIENTE', ago(0, 7), [plainItem(1)], ship('Prueba Bold Rechazo', 'Cali', 'Valle del Cauca', '3000000012', MAIL), { paymentMethod: 'BOLD', salesChannel: 'Tienda Online' }),
  mk('TEST-BOLD-SYNC', 'PAGO PENDIENTE', ago(0, 8), [plainItem(2, 'Rojo')], ship('Prueba Bold Sync', 'Bogotá', 'Cundinamarca', '3000000013', MAIL), { paymentMethod: 'BOLD', salesChannel: 'Tienda Online' }),
  // Datos incompletos: la lista y el drawer no deben romperse
  mk('TEST-INCOMPLETO', 'CONFIRMADO', ago(0, 5), [], { name: 'Sin datos', address: '', department: '', city: '', phone: '', email: '' }, { stockDecremented: true }),
];
await db.collection('orders').insertMany(orders);

console.log(`Sembrado en ${db.databaseName}: ${orders.length} pedidos TEST-* y ${2 + extraProducts.length} productos TEST (stock inicial ${stockProd.stock}).`);
await client.close();
