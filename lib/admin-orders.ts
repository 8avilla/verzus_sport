import type { Db, Document, Filter } from 'mongodb';
import type { Order, OrderHistoryEntry, OrderItem, OrderStatus, SalesChannel } from '@/types';

// Los pedidos del panel se cargan por ventana: los recientes y los que siguen activos. El resto se pide bajo demanda.
export const ORDER_WINDOW_DAYS = 120;
export const ORDER_PAGE_SIZE = 100;
const TERMINAL_STATUSES = ['ENTREGADO', 'CANCELADO', 'FAILED'];

const STATUS_MAP: Record<string, OrderStatus> = {
  PAID: 'CONFIRMADO',
  PAGADO: 'CONFIRMADO',
  'PEDIDO TOMADO': 'EN PREPARACIÓN',
  PENDING: 'PAGO PENDIENTE',
  'PAGO SIN CONFIRMAR': 'PAGO PENDIENTE',
};

const toIso = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(v as string).toISOString());

export function mapOrderDoc(doc: Document): Order {
  const rawStatus = doc.status as string;
  let channel: SalesChannel = 'Tienda Online';
  if (doc.salesChannel) channel = doc.salesChannel as SalesChannel;
  else if (doc.paymentMethod === 'WHATSAPP') channel = 'Whatsapp';

  const d = doc.shippingDetails as Record<string, unknown> | undefined;
  const history: OrderHistoryEntry[] = Array.isArray(doc.history)
    ? (doc.history as Array<Omit<OrderHistoryEntry, 'at'> & { at: unknown }>).map(h => ({ at: toIso(h.at), by: h.by, changes: h.changes }))
    : [];

  return {
    _id: doc._id.toString(),
    orderId: doc.orderId as string,
    items: (doc.items as OrderItem[]) ?? [],
    totalPrice: doc.totalPrice as number,
    shippingPrice: (doc.shippingPrice as number) ?? 0,
    shippingDetails: {
      name: (d?.name as string) ?? '',
      address: (d?.address as string) ?? '',
      department: (d?.department as string) ?? '',
      city: (d?.city as string) ?? '',
      phone: (d?.phone as string) ?? '',
      email: (d?.email as string) ?? '',
    },
    status: STATUS_MAP[rawStatus] ?? (rawStatus as OrderStatus),
    paymentMethod: (doc.paymentMethod as string) ?? 'BOLD',
    salesChannel: channel,
    notes: (doc.notes as string) ?? '',
    deleted: false,
    trackingNumber: (doc.trackingNumber as string) ?? '',
    carrier: (doc.carrier as string) ?? '',
    history,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
    transactionDetails: doc.transactionDetails as Order['transactionDetails'],
  };
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface OrderQuery {
  /** 'window' = recientes + activos (carga inicial); si no, se usan before/from/to/q. */
  scope?: 'window';
  before?: string;
  from?: string;
  to?: string;
  q?: string;
  limit?: number;
}

export async function queryOrders(db: Db, p: OrderQuery): Promise<{ orders: Order[]; hasMore: boolean }> {
  const and: Filter<Document>[] = [{ deleted: { $ne: true } }];

  if (p.scope === 'window') {
    const cutoff = new Date(Date.now() - ORDER_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    and.push({ $or: [{ createdAt: { $gte: cutoff } }, { status: { $nin: TERMINAL_STATUSES } }] });
  } else {
    const range: Record<string, Date> = {};
    if (p.before) range.$lt = new Date(p.before);
    if (p.from) range.$gte = new Date(p.from);
    if (p.to) range.$lte = new Date(p.to);
    if (Object.keys(range).length) and.push({ createdAt: range });
  }

  const q = p.q?.trim();
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    and.push({ $or: [{ orderId: rx }, { 'shippingDetails.name': rx }, { 'shippingDetails.phone': rx }, { 'shippingDetails.city': rx }, { 'items.product.name': rx }] });
  }

  const limit = p.scope === 'window' ? 0 : Math.min(Math.max(p.limit ?? ORDER_PAGE_SIZE, 1), 500);
  const cursor = db.collection('orders').find({ $and: and }).sort({ createdAt: -1 });
  const docs = await (limit ? cursor.limit(limit + 1) : cursor).toArray();
  const hasMore = limit ? docs.length > limit : true;
  return { orders: (limit ? docs.slice(0, limit) : docs).map(mapOrderDoc), hasMore };
}
