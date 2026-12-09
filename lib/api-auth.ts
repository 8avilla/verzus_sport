import { checkAuth } from '@/lib/crypto';

/** Para rutas de API de administración: devuelve una respuesta 401 si no hay sesión válida, o null si todo bien. */
export async function requireAdmin(): Promise<Response | null> {
  const session = await checkAuth();
  if (!session) return Response.json({ error: 'No autorizado' }, { status: 401 });
  return null;
}

/** Lee el cuerpo JSON de la petición; devuelve undefined si es inválido o está vacío. */
export async function readJson(request: Request): Promise<unknown | undefined> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** Para operaciones de administrador (usuarios, configuración, mantenimiento): 401 sin sesión, 403 si el rol no es admin. */
export async function requireAdminRole(): Promise<Response | null> {
  const session = await checkAuth();
  if (!session) return Response.json({ error: 'No autorizado' }, { status: 401 });
  if (session.role !== 'admin') {
    return Response.json({ error: 'Permisos insuficientes. Solo administradores.' }, { status: 403 });
  }
  return null;
}
