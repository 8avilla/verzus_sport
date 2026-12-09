// Precalienta la tienda tras un deploy/reinicio: genera la caché de datos y las imágenes optimizadas
// (la primera vez que alguien pide una imagen, Next la convierte con sharp y es lo más lento).
//   node scripts/warmup.mjs [urlBase=http://localhost:3090]
const base = (process.argv[2] || process.env.WARMUP_URL || 'http://localhost:3090').replace(/\/$/, '');
const pages = ['/'];
const ACCEPTS = ['image/avif,image/webp,image/*', 'image/webp,image/*']; // Chrome/Edge y Safari/otros

const t0 = Date.now();
const imgs = new Set();
for (const p of pages) {
  const started = Date.now();
  const res = await fetch(base + p).catch(e => ({ ok: false, status: e.message }));
  if (!res.ok) {
    console.error(`✗ ${p} -> ${res.status}`);
    process.exit(1);
  }
  const html = await res.text();
  console.log(`✓ ${p} ${Date.now() - started} ms`);
  for (const m of html.matchAll(/\/_next\/image\?[^"'\s,]+/g)) imgs.add(m[0].replace(/&amp;/g, '&'));
}

let ok = 0, fail = 0;
const queue = [...imgs].flatMap(u => ACCEPTS.map(a => [u, a]));
async function worker() {
  for (let job; (job = queue.shift()); ) {
    const [u, accept] = job;
    try {
      const r = await fetch(base + u, { headers: { accept } });
      await r.arrayBuffer();
      r.ok ? ok++ : fail++;
    } catch {
      fail++;
    }
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
console.log(`Imágenes: ${ok} ok, ${fail} con error (${imgs.size} URLs) · total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
