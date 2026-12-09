import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const cmd = process.argv[2] || 'dev';

function getPort() {
  const envFiles = ['.env.local', '.env'];
  for (const file of envFiles) {
    const filePath = path.join(process.cwd(), file);
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const match = content.match(/^PORT=(\d+)/m);
        if (match) {
          return match[1];
        }
      } catch {
        // Ignore errors reading file
      }
    }
  }
  return '3090'; // fallback default port
}

const port = getPort();

// Aviso de qué base de datos usará `npm run dev` (para no confundir producción con pruebas).
function dbBanner() {
  try {
    const t = fs.readFileSync(path.join(process.cwd(), '.env.local'), 'utf8').match(/^DATABASE_URL=(.*)$/m);
    if (!t) return;
    const u = new URL(t[1].trim().replace(/^["']|["']$/g, ''));
    const name = u.pathname.replace(/^\//, '');
    const isTest = name.endsWith('_test');
    console.log(`\n[db] ${u.host}/${name}  ${isTest ? '(PRUEBAS)' : '⚠  PRODUCCIÓN: lo que hagas aquí cambia los datos reales de la tienda'}`);
    if (!isTest) console.log('[db] Para trabajar sin riesgo usa: npm run dev:test  (base *_test, puerto 3091)\n');
  } catch { /* sin .env.local: nada que avisar */ }
}
if (cmd === 'dev') dbBanner();
const args = cmd === 'dev' ? ['dev', '-p', port] : ['start', '-p', port];

const isWin = process.platform === 'win32';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

const child = spawn(npxCmd, ['next', ...args], {
  stdio: 'inherit'
});

child.on('close', (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0));
});

// Reenviar las señales al proceso de Next: sin esto, `pm2 restart/stop` mata este wrapper
// pero deja a `next start` huérfano ocupando el puerto (EADDRINUSE) y sirviendo un build viejo.
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    if (!child.killed) child.kill(sig);
  });
}
