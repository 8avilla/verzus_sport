import { createRequire } from 'module';
const require = createRequire(process.cwd() + '/');
const { MongoClient } = require('mongodb');
const client = await new MongoClient(process.env.DATABASE_URL).connect();
const db = client.db();
if (db.databaseName !== 'camisetas') throw new Error('DB inesperada: ' + db.databaseName);
console.log('colecciones previas:', (await db.listCollections().toArray()).map(c => c.name));
const cats = [
  ['Camisetas', 'camisetas'], ['América', 'america'], ['Millonarios', 'millonarios'], ['Medellín', 'medellin'],
  ['Santa Fe', 'santa-fe'], ['Nacional', 'nacional'], ['Junior', 'junior'], ['Real Cartagena', 'real-cartagena'],
];
const now = new Date();
for (const [i, [name, slug]] of cats.entries()) {
  const r = await db.collection('categories').updateOne(
    { slug },
    { $setOnInsert: { name, slug, order: i, createdAt: now, updatedAt: now } },
    { upsert: true });
  console.log(slug, r.upsertedCount ? 'creada' : 'ya existía');
}
await db.collection('categories').createIndex({ slug: 1 }, { unique: true, name: 'slug_1' });
console.log(await db.collection('categories').find({}, { projection: { _id: 0, name: 1, slug: 1, order: 1 } }).sort({ order: 1 }).toArray());
await client.close();
