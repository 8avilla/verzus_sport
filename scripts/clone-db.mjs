// Clona la base de producción en una base de pruebas del mismo cluster (documentos + índices).
// La base de origen SOLO se lee. Si la de destino ya tiene datos, aborta salvo que se use --replace
// (que vacía únicamente las colecciones del destino, nunca las del origen).
//
//   node --env-file=.env.local scripts/clone-db.mjs [nombreDestino=camisetas_test] [--replace]
import { MongoClient } from 'mongodb';

const args = process.argv.slice(2);
const replace = args.includes('--replace');
const targetName = args.find(a => !a.startsWith('--')) ?? 'camisetas_test';

const uri = process.env.DATABASE_URL;
if (!uri) throw new Error('DATABASE_URL no está definido');

const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 }).connect();
const src = client.db();
const dst = client.db(targetName);

if (src.databaseName === targetName) throw new Error('El destino es la misma base que el origen: abortado.');
console.log(`Origen : ${src.databaseName} (solo lectura)\nDestino: ${targetName}${replace ? ' (--replace)' : ''}\n`);

const srcCols = (await src.listCollections({ type: 'collection' }).toArray()).map(c => c.name).filter(n => !n.startsWith('system.'));

// Seguridad: no pisar un destino con datos
for (const name of (await dst.listCollections().toArray()).map(c => c.name)) {
  const n = await dst.collection(name).estimatedDocumentCount();
  if (n > 0 && !replace) throw new Error(`El destino ya tiene datos en "${name}" (${n} docs). Usa --replace para sobrescribir.`);
}

let failed = false;
for (const name of srcCols) {
  const from = src.collection(name);
  const to = dst.collection(name);

  if (replace) await to.deleteMany({});

  let copied = 0;
  let batch = [];
  for await (const doc of from.find({})) {
    batch.push(doc);
    if (batch.length === 1000) {
      await to.insertMany(batch, { ordered: false });
      copied += batch.length;
      batch = [];
    }
  }
  if (batch.length) {
    await to.insertMany(batch, { ordered: false });
    copied += batch.length;
  }
  if (copied === 0) await dst.createCollection(name).catch(() => {});

  // Índices (el _id ya existe)
  const indexes = (await from.indexes()).filter(i => i.name !== '_id_');
  for (const { v, ns, key, ...opts } of indexes) await to.createIndex(key, opts);

  const [a, b] = [await from.countDocuments(), await to.countDocuments()];
  const ok = a === b;
  if (!ok) failed = true;
  console.log(`${ok ? '✓' : '✗'} ${name.padEnd(16)} origen ${a} → destino ${b}  (índices extra: ${indexes.length})`);
}

await client.close();
if (failed) {
  console.error('\nHay diferencias de conteo.');
  process.exit(1);
}
console.log(`\nListo: ${targetName} es una copia de ${src.databaseName}.`);
