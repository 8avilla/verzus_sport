// Crea .env.test.local (credenciales PROPIAS de las pruebas) a partir de .env.test.example.
// Toma de .env.local solo el servidor de Mongo (usuario/host) y cambia el nombre de la base a *_test.
// No sobrescribe un archivo existente salvo con --force.
//   npm run test:init            (o: node scripts/init-test-env.mjs [--force])
import fs from 'node:fs';

const force = process.argv.includes('--force');
const TARGET = '.env.test.local';
if (fs.existsSync(TARGET) && !force) {
  console.log(`${TARGET} ya existe. Usa --force para recrearlo.`);
  process.exit(0);
}
if (!fs.existsSync('.env.test.example')) throw new Error('Falta .env.test.example');

let dbUrl = '';
if (fs.existsSync('.env.local')) {
  const m = fs.readFileSync('.env.local', 'utf8').match(/^\s*DATABASE_URL\s*=\s*(.*)\s*$/m);
  if (m) dbUrl = m[1].replace(/^["']|["']$/g, '');
}
if (!dbUrl) throw new Error('No encontré DATABASE_URL en .env.local para derivar la base de pruebas.');

const url = new URL(dbUrl);
const name = url.pathname.replace(/^\//, '');
url.pathname = `/${name.endsWith('_test') ? name : name + '_test'}`;

const out = fs
  .readFileSync('.env.test.example', 'utf8')
  .replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${url.toString()}`);
fs.writeFileSync(TARGET, out, { mode: 0o600 });
console.log(`Creado ${TARGET}\n  base de pruebas: ${url.host}${url.pathname}\n  (el archivo está en .gitignore; contiene la contraseña de Mongo, no lo compartas)`);
