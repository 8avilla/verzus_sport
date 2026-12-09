// Presupuestos de JS del cliente. Ejecutar después de `next build`:  node scripts/check-bundle.mjs
// Falla (exit 1) si se supera algún presupuesto. Ajusta BUDGETS conscientemente cuando haga falta.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGETS = {
  totalGzipKB: 900,    // todo el JS estático del cliente, comprimido
  largestChunkGzipKB: 160, // el chunk individual más grande, comprimido
};

function walk(dir) {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const dir = '.next/static/chunks';
const files = walk(dir).filter(f => f.endsWith('.js'));
if (!files.length) {
  console.error(`No hay JS en ${dir}: ¿corriste "next build"?`);
  process.exit(1);
}

const sizes = files.map(f => ({ f, gz: gzipSync(readFileSync(f)).length / 1024 }));
const total = sizes.reduce((a, s) => a + s.gz, 0);
const largest = sizes.reduce((a, s) => (s.gz > a.gz ? s : a));

console.log(`JS cliente (gzip): total ${total.toFixed(0)} KB (límite ${BUDGETS.totalGzipKB}), ` +
  `chunk mayor ${largest.gz.toFixed(0)} KB (límite ${BUDGETS.largestChunkGzipKB}) — ${largest.f}`);

let failed = false;
if (total > BUDGETS.totalGzipKB) { console.error('✗ Se superó el presupuesto total'); failed = true; }
if (largest.gz > BUDGETS.largestChunkGzipKB) { console.error('✗ Se superó el presupuesto del chunk mayor'); failed = true; }
process.exit(failed ? 1 : 0);
