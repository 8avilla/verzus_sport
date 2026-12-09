import sharp from 'sharp';
import { uploadBlob } from '@/lib/azure';
import { requireAdmin, readJson } from '@/lib/api-auth';

/** Solo se rotan imágenes alojadas en el almacenamiento propio (evita SSRF hacia redes internas). */
function isOwnImageUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  const hosts = new Set(['ridus.blob.core.windows.net']);
  const account = process.env.AZURE_STORAGE_CONNECTION_STRING?.match(/AccountName=([^;]+)/)?.[1];
  if (account) hosts.add(`${account}.blob.core.windows.net`);
  return hosts.has(u.hostname);
}

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  const body = (await readJson(request)) as { url?: unknown; direction?: unknown } | undefined;
  const url = body?.url;
  const direction = body?.direction;

  if (typeof url !== 'string' || !url || (direction !== 'left' && direction !== 'right')) {
    return Response.json({ error: 'Parámetros inválidos' }, { status: 400 });
  }

  if (!isOwnImageUrl(url)) {
    return Response.json({ error: 'URL de imagen no permitida' }, { status: 400 });
  }

  const res = await fetch(url);
  if (!res.ok) {
    return Response.json({ error: 'No se pudo descargar la imagen' }, { status: 502 });
  }

  const raw = Buffer.from(await res.arrayBuffer());
  const degrees = direction === 'right' ? 90 : 270;

  const rotated = await sharp(raw)
    .rotate(degrees)
    .webp({ quality: 82 })
    .toBuffer();

  const newUrl = await uploadBlob('image.webp', rotated, 'image/webp');

  return Response.json({ url: newUrl });
}
