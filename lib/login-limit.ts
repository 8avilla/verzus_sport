// Límite de intentos fallidos de inicio de sesión (en memoria del proceso; la tienda corre en una sola instancia de pm2).
// Bloquea por IP+correo y también por IP sola, para que rotar de correo no evada el límite.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_KEY = 5;
const MAX_PER_IP = 20;

const failures = new Map<string, number[]>();

function recent(key: string, now: number): number[] {
  const list = (failures.get(key) ?? []).filter(t => now - t < WINDOW_MS);
  if (list.length) failures.set(key, list);
  else failures.delete(key);
  return list;
}

export function clientIp(request: Request): string {
  const h = request.headers;
  return (
    h.get('cf-connecting-ip') ||
    h.get('x-forwarded-for')?.split(',')[0].trim() ||
    h.get('x-real-ip') ||
    'unknown'
  );
}

/** Segundos que faltan para poder reintentar, o 0 si no está bloqueado. */
export function loginBlockedFor(ip: string, email: string): number {
  const now = Date.now();
  const byKey = recent(`k:${ip}|${email}`, now);
  const byIp = recent(`i:${ip}`, now);
  const over = (list: number[], max: number) => (list.length >= max ? Math.ceil((list[0] + WINDOW_MS - now) / 1000) : 0);
  return Math.max(over(byKey, MAX_PER_KEY), over(byIp, MAX_PER_IP));
}

export function recordLoginFailure(ip: string, email: string): void {
  const now = Date.now();
  for (const key of [`k:${ip}|${email}`, `i:${ip}`]) {
    failures.set(key, [...recent(key, now), now]);
  }
  if (failures.size > 5000) failures.clear(); // tope de memoria
}

export function clearLoginFailures(ip: string, email: string): void {
  failures.delete(`k:${ip}|${email}`);
}
