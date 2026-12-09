'use client';

import { useState, useMemo, useEffect } from 'react';
import Image from 'next/image';
import { Order, Product, OrderStatus, SalesChannel, PaymentMethod } from '@/types';
import { Toast } from '@/lib/swal';
import { DEPARTMENTS } from '@/lib/colombia';

const showErrorToast = (msg: string) => Toast.fire({ icon: 'error', title: msg });

const PAYMENT_METHODS: PaymentMethod[] = ['Bold', 'Efectivo', 'Nequi', 'Bancolombia', 'Daviplata', 'Otros'];

const PM_LABELS: Record<PaymentMethod, string> = {
  Bold:        'Bold (Tarjeta / PSE)',
  Efectivo:    'Efectivo',
  Nequi:       'Nequi',
  Bancolombia: 'Bancolombia',
  Daviplata:   'Daviplata',
  Otros:       'Otros',
};

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (order: Order) => void;
}

/** Cajón para registrar un pedido manual (WhatsApp, efectivo, etc.) desde el panel. Se monta al abrirlo, así el formulario siempre empieza limpio. */
export default function CreateOrderDrawer({ open, onClose, onCreated }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const closeCreateDrawer = onClose;
  const setLocalOrders = (fn: (prev: Order[]) => Order[]) => {
    const created = fn([])[0];
    if (created) onCreated(created);
  };

  // Productos para el selector: se piden la primera vez que se abre el cajón
  useEffect(() => {
    if (!open || products.length > 0) return;
    fetch('/api/productos')
      .then(r => (r.ok ? r.json() : []))
      .then((list: Product[]) => setProducts(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, [open, products.length]);

  const [newOrderShipping, setNewOrderShipping] = useState({
    name: '',
    phone: '',
    email: '',
    department: '',
    city: '',
    address: '',
  });

  const newOrderDeptMunicipalities = useMemo(
    () => DEPARTMENTS.find(d => d.name === newOrderShipping.department)?.municipalities ?? [],
    [newOrderShipping.department]
  );
  const [newOrderItems, setNewOrderItems] = useState<{
    product: Product;
    quantity: number;
    selections: Record<string, string>;
  }[]>([]);
  const [selectedProdId, setSelectedProdId] = useState('');
  const [selectedQty, setSelectedQty] = useState(1);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [newOrderStatus, setNewOrderStatus] = useState<OrderStatus>('CONFIRMADO');
  const [newOrderChannel, setNewOrderChannel] = useState<SalesChannel>('Whatsapp');
  const [newOrderPaymentMethod, setNewOrderPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [newOrderNotes, setNewOrderNotes] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('');
  const [shippingRates, setShippingRates] = useState<{ defaultPrice: number; rates: Record<string, number> } | null>(null);
  const [newOrderShippingPrice, setNewOrderShippingPrice] = useState<number>(0);
  const [manualShippingPrice, setManualShippingPrice] = useState<boolean>(false);

  useEffect(() => {
    fetch('/api/shipping-rates')
      .then(r => r.json())
      .then(setShippingRates)
      .catch(() => {});
  }, []);

  const calculatedShippingPrice = useMemo(() => {
    const hasFreeShipping = newOrderItems.some(item => item.product.freeShipping);
    if (hasFreeShipping) return 0;
    if (!newOrderShipping.city || !shippingRates) return 0;
    return shippingRates.rates[newOrderShipping.city] ?? shippingRates.defaultPrice;
  }, [newOrderShipping.city, newOrderItems, shippingRates]);

  const effectiveShippingPrice = manualShippingPrice ? newOrderShippingPrice : calculatedShippingPrice;

  // Obtener producto seleccionado para añadir en pedido manual
  const selectedProduct = useMemo(() => {
    return products.find((p) => p.id === selectedProdId) || null;
  }, [products, selectedProdId]);

  const uniqueCategories = useMemo(
    () => [...new Set(products.map(p => p.category))].sort(),
    [products]
  );

  const filteredForSelector = useMemo(() => {
    return products.filter(p => {
      const matchesCategory = !productCategoryFilter || p.category === productCategoryFilter;
      const matchesSearch = !productSearch.trim() ||
        p.name.toLowerCase().includes(productSearch.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [products, productSearch, productCategoryFilter]);

  // Precargar opciones de variante y resetear cantidad al seleccionar producto
  function handleProductChange(prodId: string) {
    setSelectedProdId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      const initialVariants: Record<string, string> = {};
      prod.variantGroups?.forEach((vg) => {
        if (vg.options && vg.options.length > 0) {
          initialVariants[vg.name] = vg.options[0];
        }
      });
      setSelectedVariants(initialVariants);
    } else {
      setSelectedVariants({});
    }
    setSelectedQty(1);
  }

  // Añadir ítem al pedido manual
  function handleAddItem() {
    if (!selectedProduct) return;
    
    const existsIdx = newOrderItems.findIndex(
      (item) =>
        item.product.id === selectedProduct.id &&
        JSON.stringify(item.selections) === JSON.stringify(selectedVariants)
    );

    if (existsIdx > -1) {
      setNewOrderItems((prev) => {
        const updated = [...prev];
        updated[existsIdx].quantity += selectedQty;
        return updated;
      });
    } else {
      setNewOrderItems((prev) => [
        ...prev,
        {
          product: selectedProduct,
          quantity: selectedQty,
          selections: { ...selectedVariants },
        },
      ]);
    }

    setSelectedProdId('');
  }

  // Remover ítem del pedido manual
  function handleRemoveItem(idx: number) {
    setNewOrderItems((prev) => prev.filter((_, i) => i !== idx));
  }

  // Calcular total de pedido manual
  const newOrderTotal = useMemo(() => {
    return newOrderItems.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  }, [newOrderItems]);

  // Crear Pedido Manual
  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    const { name, phone, address, department, city } = newOrderShipping;
    if (!name.trim() || !phone.trim() || !address.trim() || !department.trim() || !city.trim()) {
      showErrorToast('Por favor completa los campos de envío obligatorios (Nombre, Celular, Dirección, Departamento, Ciudad).');
      return;
    }

    if (newOrderItems.length === 0) {
      showErrorToast('Por favor agrega al menos un producto al pedido.');
      return;
    }

    setIsCreating(true);
    try {
      const formattedItems = newOrderItems.map((item) => ({
        product: {
          id: item.product.id,
          name: item.product.name,
          category: item.product.category,
          price: item.product.price,
          images: item.product.images,
        },
        quantity: item.quantity,
        selections: item.selections,
      }));

      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: formattedItems,
          totalPrice: newOrderTotal + effectiveShippingPrice,
          shippingPrice: effectiveShippingPrice,
          shippingDetails: newOrderShipping,
          paymentMethod: newOrderPaymentMethod,
          status: newOrderStatus,
          salesChannel: newOrderChannel,
          notes: newOrderNotes,
        }),
      });

      if (!response.ok) {
        throw new Error('Error al registrar el pedido manual');
      }

      const data = await response.json();
      const newOrder = data.order as Order;

      setLocalOrders((prev) => [newOrder, ...prev]);
      closeCreateDrawer();
    } catch (err) {
      showErrorToast('Error al registrar el pedido. Intente de nuevo.');
      console.error(err);
    } finally {
      setIsCreating(false);
    }
  }

  // Esc cierra el cajón
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !isCreating) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  return (
    <>
      {open && (
        <>
          {/* Backdrop con Blur */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 transition-opacity animate-fade-in"
            onClick={() => {
              if (!isCreating) closeCreateDrawer();
            }}
          />

          {/* Drawer Panel */}
          <div className="fixed top-0 right-0 h-full w-full max-w-lg bg-white z-50 flex flex-col border-l border-gray-200 shadow-2xl animate-slide-in text-black">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 shrink-0">
              <div>
                <h2 className="text-lg font-semibold italic text-black" style={{ fontFamily: 'var(--font-dm-serif)' }}>
                  Crear Nuevo Pedido
                </h2>
                <p className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wider">
                  Registro manual en el panel de administración
                </p>
              </div>
              <button
                onClick={closeCreateDrawer}
                disabled={isCreating}
                className="text-gray-400 hover:text-black transition-colors p-1 disabled:opacity-50"
                aria-label="Cerrar panel"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleCreateOrder} className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Sección 1: Datos de Envío */}
              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-gray-400 font-bold border-b border-gray-100 pb-1.5">
                  1. Datos del Cliente y Envío
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Nombre Completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={newOrderShipping.name}
                      onChange={(e) => setNewOrderShipping(prev => ({ ...prev, name: e.target.value }))}
                      disabled={isCreating}
                      placeholder="Ej. Juan Pérez"
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Celular / Teléfono *
                    </label>
                    <input
                      type="tel"
                      required
                      value={newOrderShipping.phone}
                      onChange={(e) => setNewOrderShipping(prev => ({ ...prev, phone: e.target.value }))}
                      disabled={isCreating}
                      placeholder="Ej. 3001234567"
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Correo Electrónico
                    </label>
                    <input
                      type="email"
                      value={newOrderShipping.email}
                      onChange={(e) => setNewOrderShipping(prev => ({ ...prev, email: e.target.value }))}
                      disabled={isCreating}
                      placeholder="Ej. juan@correo.com"
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Departamento *
                    </label>
                    <select
                      required
                      value={newOrderShipping.department}
                      onChange={(e) => setNewOrderShipping(prev => ({ ...prev, department: e.target.value, city: '' }))}
                      disabled={isCreating}
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    >
                      <option value="">Selecciona un departamento</option>
                      {DEPARTMENTS.map(d => (
                        <option key={d.name} value={d.name}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Ciudad *
                    </label>
                    <select
                      required
                      value={newOrderShipping.city}
                      onChange={(e) => setNewOrderShipping(prev => ({ ...prev, city: e.target.value }))}
                      disabled={isCreating || !newOrderShipping.department}
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black disabled:bg-gray-50 disabled:text-gray-400"
                    >
                      <option value="">Selecciona una ciudad</option>
                      {newOrderDeptMunicipalities.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Dirección *
                    </label>
                    <input
                      type="text"
                      required
                      value={newOrderShipping.address}
                      onChange={(e) => setNewOrderShipping(prev => ({ ...prev, address: e.target.value }))}
                      disabled={isCreating}
                      placeholder="Ej. Calle 123 # 45-67 Apt 101"
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    />
                  </div>
                </div>
              </div>

              {/* Sección 2: Selección de Artículos */}
              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-gray-400 font-bold border-b border-gray-100 pb-1.5">
                  2. Selección de Productos
                </h3>
                
                {/* Selector de Producto */}
                <div className="space-y-3 bg-gray-50 border border-gray-100 rounded-xl p-4">
                  {/* Filtros */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2 relative">
                      <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
                        <svg className="h-3.5 w-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                      </span>
                      <input
                        type="text"
                        value={productSearch}
                        onChange={e => { setProductSearch(e.target.value); setSelectedProdId(''); }}
                        disabled={isCreating}
                        placeholder="Buscar por nombre..."
                        className="block w-full pl-8 pr-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                      />
                    </div>
                    <div className="col-span-2">
                      <select
                        value={productCategoryFilter}
                        onChange={e => { setProductCategoryFilter(e.target.value); setSelectedProdId(''); }}
                        disabled={isCreating}
                        className="block w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                      >
                        <option value="">Todas las categorías</option>
                        {uniqueCategories.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Select de producto filtrado */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold">
                        Elegir Producto
                      </label>
                      <span className="text-[10px] text-gray-400">
                        {filteredForSelector.length} de {products.length}
                      </span>
                    </div>
                    <select
                      value={selectedProdId}
                      onChange={(e) => handleProductChange(e.target.value)}
                      disabled={isCreating}
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    >
                      <option value="">-- Selecciona un producto --</option>
                      {filteredForSelector.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — ${p.price.toLocaleString('es-CO')}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedProduct && (
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      {/* Opciones de Variantes */}
                      {selectedProduct.variantGroups?.map((vg) => (
                        <div key={vg.name}>
                          <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1">
                            {vg.name}
                          </label>
                          <select
                            value={selectedVariants[vg.name] || ''}
                            onChange={(e) =>
                              setSelectedVariants((prev) => ({ ...prev, [vg.name]: e.target.value }))
                            }
                            disabled={isCreating}
                            className="block w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                          >
                            {vg.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}

                      {/* Cantidad */}
                      <div>
                        <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1">
                          Cantidad
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={selectedQty}
                          onChange={(e) => setSelectedQty(Math.max(1, parseInt(e.target.value) || 1))}
                          disabled={isCreating}
                          className="block w-full px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                        />
                      </div>

                      <div className="col-span-2 pt-1">
                        <button
                          type="button"
                          onClick={handleAddItem}
                          className="w-full bg-black hover:bg-brand-600 text-white py-2 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          Añadir al Pedido
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Lista de Artículos Agregados */}
                <div>
                  <h4 className="text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-2">
                    Artículos en la Orden ({newOrderItems.length})
                  </h4>
                  {newOrderItems.length === 0 ? (
                    <div className="border border-dashed border-gray-200 rounded-lg p-6 text-center text-xs text-gray-400 bg-gray-50/20">
                      No has agregado ningún artículo aún.
                    </div>
                  ) : (
                    <ul className="border border-gray-100 rounded-xl divide-y divide-gray-100 overflow-hidden bg-white shadow-xs">
                      {newOrderItems.map((item, idx) => {
                        const selections = Object.entries(item.selections)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(', ');
                        return (
                          <li key={idx} className="p-3 flex items-center justify-between gap-4 text-xs">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative w-8 h-8 rounded overflow-hidden bg-gray-50 border border-gray-100 shrink-0">
                                {item.product.images?.[0] ? (
                                  <Image
                                    src={item.product.images[0]}
                                    alt={item.product.name}
                                    fill
                                    sizes="32px"
                                    className="object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-gray-100 flex items-center justify-center text-[6px] text-gray-400">
                                    Sin foto
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="font-semibold text-black block truncate font-medium">
                                  {item.quantity}x {item.product.name}
                                </span>
                                {selections && (
                                  <span className="text-gray-400 block text-[10px] truncate">{selections}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-black font-semibold">
                                ${(item.product.price * item.quantity).toLocaleString('es-CO')}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(idx)}
                                disabled={isCreating}
                                className="text-red-500 hover:text-brand-700 transition-colors p-1 disabled:opacity-50 cursor-pointer"
                                aria-label="Remover artículo"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {/* Sección 3: Datos de la Orden */}
              <div className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-gray-400 font-bold border-b border-gray-100 pb-1.5">
                  3. Detalles de Facturación
                </h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Estado Inicial
                    </label>
                    <select
                      value={newOrderStatus}
                      onChange={(e) => setNewOrderStatus(e.target.value as OrderStatus)}
                      disabled={isCreating}
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    >
                      <option value="NUEVO PEDIDO">Nuevo pedido</option>
                      <option value="PAGO PENDIENTE">Pago pendiente</option>
                      <option value="CONFIRMADO">Confirmado</option>
                      <option value="EN PREPARACIÓN">En preparación</option>
                      <option value="ENVIADO">Enviado</option>
                      <option value="ENTREGADO">Entregado</option>
                      <option value="CANCELADO">Cancelado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Canal de Venta
                    </label>
                    <select
                      value={newOrderChannel}
                      onChange={(e) => setNewOrderChannel(e.target.value as SalesChannel)}
                      disabled={isCreating}
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    >
                      <option value="Whatsapp">WhatsApp</option>
                      <option value="Tienda Online">Tienda Online</option>
                      <option value="Redes sociales">Redes sociales</option>
                      <option value="Otros">Otros</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Método de Pago
                    </label>
                    <select
                      value={newOrderPaymentMethod}
                      onChange={(e) => setNewOrderPaymentMethod(e.target.value as PaymentMethod)}
                      disabled={isCreating}
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    >
                      {PAYMENT_METHODS.map(pm => (
                        <option key={pm} value={pm}>{PM_LABELS[pm]}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Valor de Domicilio
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={manualShippingPrice ? newOrderShippingPrice : effectiveShippingPrice}
                      onChange={(e) => {
                        setNewOrderShippingPrice(Number(e.target.value));
                        setManualShippingPrice(true);
                      }}
                      disabled={isCreating}
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Total de la Orden
                    </label>
                    <div className="h-9 flex items-center text-base font-bold text-brand-600" style={{ fontFamily: 'var(--font-dm-serif)' }}>
                      ${(newOrderTotal + effectiveShippingPrice).toLocaleString('es-CO')}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[10px] uppercase tracking-wider text-gray-500 font-bold mb-1.5">
                      Notas Internas del Pedido
                    </label>
                    <textarea
                      rows={3}
                      value={newOrderNotes}
                      onChange={(e) => setNewOrderNotes(e.target.value)}
                      disabled={isCreating}
                      placeholder="Redacta la transportadora, guía de despacho o comentarios relevantes de la venta..."
                      className="block w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20 focus:border-brand-600 transition-all text-black resize-none"
                    />
                  </div>
                </div>
              </div>
            </form>

            {/* Footer */}
            <div className="border-t border-gray-100 p-6 bg-gray-50 shrink-0 flex gap-3">
              <button
                type="button"
                onClick={handleCreateOrder}
                disabled={isCreating}
                className="flex-1 bg-brand-600 hover:bg-brand-700 disabled:bg-red-400 text-white py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isCreating ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Registrando...
                  </>
                ) : (
                  'Crear Pedido'
                )}
              </button>
              <button
                type="button"
                onClick={closeCreateDrawer}
                disabled={isCreating}
                className="px-5 py-2.5 border border-gray-300 hover:bg-gray-100 disabled:opacity-50 text-gray-700 bg-white rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
