// Entorno para pruebas: usa .env.test.local (credenciales propias; plantilla en .env.test.example) y lo redirige
// a la COPIA de la base (nunca a producción). Sin ese archivo, deriva de .env.local con una advertencia.
// Devuelve un objeto de variables listo para pasar a procesos hijos. Aborta si no puede garantizar que
// la base de destino termina en "_test".
import fs from 'node:fs';

export const TEST_PORT = process.env.TEST_PORT ?? '3091';
export const TEST_DB_SUFFIX = '_test';
export const TEST_BOLD_SECRET = 'e2e-bold-secret';
export const FAKE_BOLD_PORT = process.env.FAKE_BOLD_PORT ?? '3092';

function readEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

export const TEST_ENV_FILE = '.env.test.local';

export function buildTestEnv() {
  const env = { ...process.env };
  const testFile = readEnvFile(TEST_ENV_FILE);
  const hasTestFile = Object.keys(testFile).length > 0;

  if (hasTestFile) {
    // Entorno de pruebas propio: solo .env.test.local (no se lee .env.local, para no mezclar credenciales).
    for (const [k, v] of Object.entries(testFile)) if (env[k] === undefined) env[k] = v;
  } else {
    // Compatibilidad: sin .env.test.local, se deriva de .env.local. Conviene crearlo con `npm run test:init`.
    console.warn(`[test-env] No existe ${TEST_ENV_FILE}: se derivará de .env.local. Créalo con: npm run test:init`);
    for (const [k, v] of Object.entries(readEnvFile('.env.local'))) if (env[k] === undefined) env[k] = v;
  }
  if (!env.DATABASE_URL) throw new Error(`DATABASE_URL no está definido (${hasTestFile ? TEST_ENV_FILE : '.env.local'})`);

  const url = new URL(env.DATABASE_URL);
  const prodName = url.pathname.replace(/^\//, '');
  const testName = prodName.endsWith(TEST_DB_SUFFIX) ? prodName : `${prodName}${TEST_DB_SUFFIX}`;
  url.pathname = `/${testName}`;
  env.DATABASE_URL = url.toString();

  // Efectos externos desactivados: sin correos reales, sin Bold real, sin subida a Azure.
  // Bold: claves y servidor de mentira (e2e/fake-bold.ts) para probar firma del webhook y sincronización.
  if (!hasTestFile || !String(env.NEXT_PUBLIC_BOLD_API_KEY ?? '').startsWith('e2e-')) env.NEXT_PUBLIC_BOLD_API_KEY = 'e2e-bold-key';
  if (!hasTestFile || env.BOLD_SECRET_KEY === undefined || env.BOLD_SECRET_KEY === process.env.BOLD_SECRET_KEY) env.BOLD_SECRET_KEY = TEST_BOLD_SECRET;
  env.BOLD_API_URL = `http://127.0.0.1:${FAKE_BOLD_PORT}/v2/payment-voucher`;

  if (process.env.TEST_LIVE_MAIL === '1') {
    // Correo REAL (Mailgun), pero solo hacia una dirección autorizada: MAIL_ONLY_TO descarta cualquier otra.
    const to = process.env.LIVE_EMAIL_TO;
    if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw new Error('TEST_LIVE_MAIL=1 requiere LIVE_EMAIL_TO=<correo>');
    // Credenciales: las de .env.test.local si las rellenaste; si no, las de .env.local (solo en este modo explícito).
    const fallback = readEnvFile('.env.local');
    for (const k of ['MAILGUN_API_KEY', 'MAILGUN_DOMAIN', 'MAILGUN_BASE_URL', 'MAILGUN_FROM_EMAIL', 'MAILGUN_FROM_NAME']) {
      if (!testFile[k] || k === 'MAILGUN_BASE_URL' && testFile[k].includes('127.0.0.1')) env[k] = process.env[k] ?? fallback[k] ?? '';
    }
    if (!env.MAILGUN_API_KEY || !env.MAILGUN_DOMAIN) throw new Error('Faltan credenciales de Mailgun (.env.test.local o .env.local)');
    env.MAIL_ONLY_TO = to;
  } else {
    env.MAILGUN_API_KEY = '';
    env.MAILGUN_BASE_URL = 'http://127.0.0.1:9'; // conexión rechazada: ningún correo sale a internet
  }
  env.AZURE_STORAGE_CONNECTION_STRING = '';
  env.PORT = TEST_PORT;
  env.NEXT_DIST_DIR = '.next-test';
  env.NEXT_TELEMETRY_DISABLED = '1';
  env.NODE_ENV = env.NODE_ENV === 'production' ? 'production' : 'development';

  // Next.js siempre carga también el .env.local de la carpeta (aunque muestre "Environments: .env.local"), pero lo que ya
  // está en el proceso tiene prioridad. Para que ninguna variable de producción se cuele si mañana se añade una nueva
  // a .env.local, toda clave que exista allí y no esté definida en el entorno de pruebas se deja vacía.
  if (hasTestFile) {
    for (const k of Object.keys(readEnvFile('.env.local'))) {
      if (env[k] === undefined && k !== 'HOSTNAME') env[k] = '';
    }
  }

  assertTestDb(env.DATABASE_URL);
  return env;
}

export function assertTestDb(uri) {
  const name = new URL(uri).pathname.replace(/^\//, '');
  if (!name.endsWith(TEST_DB_SUFFIX)) {
    throw new Error(`Seguridad: la base "${name}" no termina en "${TEST_DB_SUFFIX}". Abortado.`);
  }
  return name;
}
