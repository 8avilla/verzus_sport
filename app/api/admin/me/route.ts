import { checkAuth } from '@/lib/crypto';

/** Rol de la sesión actual (para que el menú oculte lo que solo ve un administrador). */
export async function GET() {
  const session = await checkAuth();
  if (!session) return Response.json({ error: 'No autorizado' }, { status: 401 });
  return Response.json({ role: session.role, email: session.email ?? null });
}
