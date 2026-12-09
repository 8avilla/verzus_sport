import crypto from 'node:crypto';

/** Cabeceras donde Bold puede enviar la firma (la documentación actual usa x-bold-signature). */
export function getBoldSignature(headers: Headers): string | null {
  return headers.get('x-bold-signature') ?? headers.get('bold-signature');
}

const hmacHex = (key: string, data: string) => crypto.createHmac('sha256', key).update(data).digest('hex');

/**
 * Valida la firma de un webhook de Bold.
 * Documentación: HMAC-SHA256 (hex) del cuerpo codificado en Base64, con la llave secreta
 * (en modo de pruebas la llave es una cadena vacía). Se acepta también el esquema anterior
 * (HMAC del cuerpo sin codificar) para no romper notificaciones antiguas. Comparación en tiempo constante.
 */
export function verifyBoldSignature(rawBody: string, signature: string | null, secretKey: string): boolean {
  if (!signature) return false;
  const received = Buffer.from(signature.trim().toLowerCase(), 'utf8');
  const candidates = [hmacHex(secretKey, Buffer.from(rawBody, 'utf8').toString('base64')), hmacHex(secretKey, rawBody)];
  return candidates.some(c => {
    const expected = Buffer.from(c, 'utf8');
    return expected.length === received.length && crypto.timingSafeEqual(expected, received);
  });
}

/** Referencia del pedido: la documentación la ubica en data.metadata.reference (se mantiene data.reference por compatibilidad). */
export function getBoldReference(data: Record<string, unknown> | undefined): string | null {
  const meta = data?.metadata as { reference?: unknown } | undefined;
  const ref = meta?.reference ?? data?.reference;
  return typeof ref === 'string' && ref.trim() ? ref.trim() : null;
}
