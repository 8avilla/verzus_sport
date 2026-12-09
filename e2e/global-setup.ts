import fs from 'node:fs';
import { startFakeBold } from './fake-bold';
import { reseed, signSession, withDb, env } from './helpers';

export default async function globalSetup() {
  const bold = await startFakeBold();
  // Seguridad extra: la base debe ser la copia de pruebas.
  const dbName = new URL(env.DATABASE_URL).pathname.slice(1);
  if (!dbName.endsWith('_test')) throw new Error(`Base no segura para e2e: ${dbName}`);

  reseed();

  const user = await withDb(db => db.collection('admin_users').findOne({ role: 'admin' }));
  if (!user) throw new Error('No hay usuario admin en la copia de la base');
  const token = signSession({ userId: String(user._id), email: user.email, role: 'admin' });

  const port = process.env.TEST_PORT ?? '3091';
  fs.mkdirSync('e2e/.auth', { recursive: true });
  fs.writeFileSync(
    'e2e/.auth/admin.json',
    JSON.stringify({
      cookies: [{ name: 'admin_session', value: token, domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax', expires: -1 }],
      origins: [{ origin: `http://localhost:${port}`, localStorage: [] }],
    })
  );

  return async () => {
    await new Promise(r => bold.close(() => r(null)));
  };
}
