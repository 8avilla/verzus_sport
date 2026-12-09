import { redirect } from 'next/navigation';

// "Crear pedido" ahora es un cajón dentro del gestor de pedidos; esta ruta abre el gestor con el cajón abierto.
export default function NuevoPedidoRedirect() {
  redirect('/admin/pedidos/v2?nuevo=1');
}
