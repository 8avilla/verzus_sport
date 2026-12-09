// Se ejecuta una vez al arrancar el servidor, antes de atender peticiones.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Abre la conexión a MongoDB (DNS + TLS con Atlas) en segundo plano para que la primera visita no la pague.
  const { getDb } = await import('@/lib/mongodb');
  getDb()
    .then(db => db.command({ ping: 1 }))
    .catch(err => console.warn('[startup] No se pudo precalentar MongoDB:', err?.message ?? err));
}
