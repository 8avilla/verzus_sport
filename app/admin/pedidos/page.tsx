import { redirect } from 'next/navigation';

// La gestión de pedidos vive en /admin/pedidos/v2; esta ruta se conserva para enlaces y marcadores antiguos.
export default async function PedidosRedirect({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  redirect(q ? `/admin/pedidos/v2?q=${encodeURIComponent(q)}` : '/admin/pedidos/v2');
}
