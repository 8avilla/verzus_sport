// Resumen (p75) de Core Web Vitals reales guardados por components/WebVitals.tsx.
//   node --env-file=.env.local scripts/web-vitals-report.mjs [días=7]
import { MongoClient } from 'mongodb';

const days = Number(process.argv[2] ?? 7);
const client = await new MongoClient(process.env.DATABASE_URL).connect();
const rows = await client.db().collection('analytics').aggregate([
  { $match: { event: 'web_vital', date: { $gte: new Date(Date.now() - days * 864e5) } } },
  { $group: { _id: { path: '$meta.path', name: '$meta.name' }, values: { $push: '$meta.value' } } },
]).toArray();
await client.close();

const p75 = a => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * 0.75))]; };
const unit = n => (n === 'CLS' ? ' (x0.001)' : n === 'INP' || n === 'LCP' || n === 'FCP' || n === 'TTFB' ? ' ms' : '');
console.log(`Core Web Vitals reales — últimos ${days} días (p75)\n`);
for (const r of rows.sort((a, b) => `${a._id.path}${a._id.name}`.localeCompare(`${b._id.path}${b._id.name}`)))
  console.log(`${String(r._id.path).padEnd(22)} ${String(r._id.name).padEnd(5)} p75=${p75(r.values)}${unit(r._id.name)}  n=${r.values.length}`);
if (!rows.length) console.log('Sin datos todavía.');
