// Arranca la app contra la copia de la base (camisetas_test) en otro puerto y otro distDir,
// para no chocar con `npm run dev` (puerto 3095, carpeta .next).
//   node scripts/run-test-server.mjs [dev|start]
import { spawn } from 'node:child_process';
import { buildTestEnv, TEST_PORT } from './test-env.mjs';

const mode = process.argv[2] === 'start' ? 'start' : 'dev';
const env = buildTestEnv();
console.log(`[test-server] ${mode} en http://localhost:${TEST_PORT} → base ${new URL(env.DATABASE_URL).pathname.slice(1)}`);
console.log('[test-server] credenciales: .env.test.local (Next mostrará también ".env.local", pero sus valores no se usan: el entorno de pruebas tiene prioridad)');

const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['next', mode, '-p', TEST_PORT], {
  stdio: 'inherit',
  env,
});
child.on('exit', code => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
