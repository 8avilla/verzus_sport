import { Suspense } from 'react';
import { getDb } from '@/lib/mongodb';
import { queryOrders } from '@/lib/admin-orders';
import GestorV2 from './GestorV2';

export const dynamic = 'force-dynamic';

export default async function PedidosV2Page() {
  const db = await getDb();
  const { orders } = await queryOrders(db, { scope: 'window' });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1
            className="text-2xl font-serif italic text-black"
            style={{ fontFamily: 'var(--font-dm-serif)' }}
          >
            Gestor de Pedidos
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Gestión completa de pedidos
          </p>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="text-sm text-gray-400 py-16 text-center">
            Cargando pedidos...
          </div>
        }
      >
        <GestorV2 initialOrders={orders} />
      </Suspense>
    </div>
  );
}
