import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { MongoClient } from 'mongodb';
import { buildTestEnv } from '../scripts/test-env.mjs';

export const env = buildTestEnv() as Record<string, string>;

/** Vuelve a dejar los datos TEST-* como al inicio (la app usa la copia, nunca producción). */
export function reseed() {
  execFileSync('node', ['scripts/seed-test-data.mjs'], { stdio: 'pipe' });
}

export async function withDb<T>(fn: (db: import('mongodb').Db) => Promise<T>): Promise<T> {
  const client = await new MongoClient(env.DATABASE_URL).connect();
  try {
    return await fn(client.db());
  } finally {
    await client.close();
  }
}

export const getOrder = (orderId: string) => withDb(db => db.collection('orders').findOne({ orderId }));
export const getStockProduct = () => withDb(db => db.collection('products').findOne({ name: 'TEST Camiseta Stock' }));

/** Token de sesión firmado igual que lib/crypto.signToken (HMAC-SHA256, 7 días). */
export function signSession(payload: object): string {
  const secret = env.ADMIN_TOKEN || 'verzus-sport-fallback-secret-2026';
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
  const data = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}
