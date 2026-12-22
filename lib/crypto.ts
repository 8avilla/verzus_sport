import crypto from 'crypto';

const SECRET = (() => {
  const t = process.env.ADMIN_TOKEN;
  if (t) return t;
  // En producción no se firma con un secreto conocido: sin ADMIN_TOKEN las sesiones no serían seguras.
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    throw new Error('ADMIN_TOKEN no está definido: es obligatorio para firmar las sesiones de administración.');
  }
  return 'verzus-sport-fallback-secret-2026';
})();

// Formato nuevo: "pbkdf2$<iteraciones>$<salt>$<hash>". El formato anterior "salt:hash" (10.000 iteraciones)
// se sigue aceptando y se vuelve a guardar con el formato nuevo en el siguiente inicio de sesión.
const PBKDF2_ITERATIONS = 210_000;
const LEGACY_ITERATIONS = 10_000;

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && ba.length > 0 && crypto.timingSafeEqual(ba, bb);
}

/** Hash PBKDF2-SHA512 con sal aleatoria: "pbkdf2$<iteraciones>$<salt>$<hash>". */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, 'sha512').toString('hex');
  return `pbkdf2$${PBKDF2_ITERATIONS}$${salt}$${hash}`;
}

function parseStored(stored: string): { iterations: number; salt: string; hash: string } | null {
  const parts = stored.split('$');
  if (parts.length === 4 && parts[0] === 'pbkdf2') {
    const iterations = parseInt(parts[1], 10);
    return iterations > 0 ? { iterations, salt: parts[2], hash: parts[3] } : null;
  }
  const legacy = stored.split(':');
  if (legacy.length === 2) return { iterations: LEGACY_ITERATIONS, salt: legacy[0], hash: legacy[1] };
  return null;
}

/** Verifica una contraseña contra el hash guardado (formato nuevo o anterior), con comparación en tiempo constante. */
export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const p = parseStored(storedHash);
    if (!p) return false;
    const computed = crypto.pbkdf2Sync(password, p.salt, p.iterations, 64, 'sha512').toString('hex');
    return safeEqualHex(p.hash, computed);
  } catch {
    return false;
  }
}

/** true si el hash guardado usa menos iteraciones que las actuales y conviene regenerarlo. */
export function passwordNeedsRehash(storedHash: string): boolean {
  const p = parseStored(storedHash);
  return !p || p.iterations < PBKDF2_ITERATIONS;
}

/**
 * Signs a payload with HMAC-SHA256, adding a 7-day expiration time.
 * Returns a simple dot-separated token: "payloadBase64.signatureBase64"
 */
export function signToken(payload: object): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7; // 7 days
  const dataStr = JSON.stringify({ ...payload, exp });
  const data = Buffer.from(dataStr).toString('base64url');
  const signature = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${signature}`;
}

export interface SessionPayload {
  userId: string;
  email: string;
  role: 'admin' | 'editor';
  exp: number;
}

/**
 * Verifies a token's signature and expiration.
 * Returns the decoded payload or null if invalid/expired.
 */
export function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, signature] = parts;
    const expectedSignature = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSignature);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    
    const payloadStr = Buffer.from(data, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadStr) as SessionPayload;
    
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
      return null; // Expired
    }
    
    return payload;
  } catch {
    return null;
  }
}

/**
 * Checks cookies for a valid session token.
 * Returns payload if authenticated, otherwise null.
 */
export async function checkAuth(): Promise<{ userId: string; email?: string; role: 'admin' | 'editor' } | null> {
  const { cookies } = await import('next/headers');
  const cookieStore = await cookies();
  const session = cookieStore.get('admin_session')?.value;
  if (!session) return null;
  
  const payload = verifyToken(session);
  if (!payload || !payload.userId) return null;
  
  return {
    userId: payload.userId,
    email: payload.email,
    role: payload.role || 'admin',
  };
}

