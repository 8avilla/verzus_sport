// Crea los índices de Mongo que usan las consultas de la tienda y el admin. Es idempotente.
//   node --env-file=.env.local scripts/create-indexes.mjs           -> solo muestra qué haría (dry-run)
//   node --env-file=.env.local scripts/create-indexes.mjs --apply   -> crea los índices
import { MongoClient } from 'mongodb';

const apply = process.argv.includes('--apply');
const uri = process.env.DATABASE_URL;
if (!uri) throw new Error('DATABASE_URL no está definido');

const INDEXES = [
  // Listados y dashboard de pedidos: orden por fecha, filtros por estado + rango de fechas
  { col: 'orders', key: { createdAt: -1 }, name: 'createdAt_-1' },
  { col: 'orders', key: { status: 1, createdAt: -1 }, name: 'status_1_createdAt_-1' },
  // Webhook de Bold, seguimiento y edición buscan por orderId (único si no hay duplicados)
  { col: 'orders', key: { orderId: 1 }, name: 'orderId_1', unique: true },
  // Analytics: rangos por fecha y conteos por evento
  { col: 'analytics', key: { date: -1 }, name: 'date_-1' },
  { col: 'analytics', key: { event: 1, date: -1 }, name: 'event_1_date_-1' },
  // Carritos abandonados: pendientes ordenados por actualización
  { col: 'abandonos', key: { converted: 1, updatedAt: -1 }, name: 'converted_1_updatedAt_-1' },
];

const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 }).connect();
const db = client.db();
console.log(apply ? 'Modo: APLICAR' : 'Modo: dry-run (usa --apply para crear)');

for (const { col, key, name, unique } of INDEXES) {
  const c = db.collection(col);
  // Si la colección aún no existe (base nueva) no hay índices; createIndex la crea al aplicar.
  const existing = (await c.indexes().catch(e => (e.codeName === 'NamespaceNotFound' ? [] : Promise.reject(e)))).map(i => i.name);
  if (existing.includes(name)) {
    console.log(`= ${col}.${name} ya existe`);
    continue;
  }

  let isUnique = !!unique;
  if (unique) {
    const field = Object.keys(key)[0];
    const dups = await c
      .aggregate([{ $group: { _id: `$${field}`, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $limit: 5 }])
      .toArray();
    if (dups.length) {
      console.warn(`! ${col}.${field} tiene duplicados (${dups.map(d => d._id).join(', ')}): se crea SIN unique`);
      isUnique = false;
    }
  }
  if (!apply) {
    console.log(`+ crearía ${col}.${name}${isUnique ? ' (unique)' : ''}`);
    continue;
  }
  await c.createIndex(key, { name, unique: isUnique });
  console.log(`+ creado ${col}.${name}${isUnique ? ' (unique)' : ''}`);
}
await client.close();
