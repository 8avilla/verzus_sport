'use client';

import Image from 'next/image';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Product, CategoryDoc, VariantGroup } from '@/types';
import { Swal, Toast } from '@/lib/swal';
import { listVariantKeys, sumVariantStock } from '@/lib/variant-stock';

const DEFAULT_CAMISETA_GROUPS = [
  { name: 'Corte', optionsStr: 'Hombre, Mujer' },
  { name: 'Talla', optionsStr: 'S, M, L, XL, XXL' },
];


type FormProduct = Omit<Product, 'id'>;

interface ProductFormProps {
  initial?: Partial<FormProduct & { id: string }>;
}

interface FormErrors {
  name?: string;
  category?: string;
  price?: string;
  purchaseCost?: string;
  description?: string;
  images?: string;
}

interface GroupError {
  name?: string;
  options?: string;
}

const DESC_MAX = 300;

// ── Validaciones ─────────────────────────────────────────────────────────────

function validateForm(form: FormProduct, categorySlugs?: string[]): FormErrors {
  const e: FormErrors = {};
  const name = form.name.trim();

  if (!name) {
    e.name = 'El nombre es obligatorio';
  } else if (name.length < 3) {
    e.name = 'Mínimo 3 caracteres';
  } else if (name.length > 100) {
    e.name = 'Máximo 100 caracteres';
  }

  if (!form.category || (categorySlugs && categorySlugs.length > 0 && !categorySlugs.includes(form.category))) {
    e.category = 'Selecciona una categoría';
  }

  if (!form.price || form.price <= 0) {
    e.price = 'El precio debe ser mayor a $0';
  }

  if (form.purchaseCost === undefined || form.purchaseCost === null || Number.isNaN(form.purchaseCost) || form.purchaseCost < 0) {
    e.purchaseCost = 'El costo de compra es obligatorio';
  }

  if (form.description.length > DESC_MAX) {
    e.description = `Máximo ${DESC_MAX} caracteres`;
  }

  if (form.images.length === 0) {
    e.images = 'Agrega al menos una imagen';
  }

  return e;
}

function getGroupErrors(inputs: { name: string; optionsStr: string }[]): (GroupError | null)[] {
  const usedNames: Record<string, number[]> = {};
  inputs.forEach((g, i) => {
    const key = g.name.trim().toLowerCase();
    if (key) {
      if (!usedNames[key]) usedNames[key] = [];
      usedNames[key].push(i);
    }
  });

  return inputs.map((g) => {
    const err: GroupError = {};
    const trimName = g.name.trim();
    const options = parseOptions(g.optionsStr);

    if (!trimName && g.optionsStr.trim()) {
      err.name = 'Escribe un nombre para este grupo';
    }
    if (trimName && (usedNames[trimName.toLowerCase()]?.length ?? 0) > 1) {
      err.name = `Nombre duplicado — ya existe otro grupo "${trimName}"`;
    }
    if (trimName && options.length === 0) {
      err.options = 'Agrega al menos una opción';
    }
    return Object.keys(err).length ? err : null;
  });
}

function parseOptions(str: string): string[] {
  return str.split(',').map(o => o.trim()).filter(Boolean);
}

function getDuplicateOptions(str: string): Set<string> {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const o of parseOptions(str)) {
    const key = o.toLowerCase();
    if (seen.has(key)) dupes.add(key);
    seen.add(key);
  }
  return dupes;
}

// ── Helpers de UI ─────────────────────────────────────────────────────────────

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <p className="text-xs text-red-500 flex items-center gap-1 mt-0.5">
      <svg className="w-3 h-3 shrink-0" fill="currentColor" viewBox="0 0 20 20">
        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
      </svg>
      {msg}
    </p>
  );
}

function inputClass(hasError: boolean) {
  return `border rounded-lg px-4 py-2.5 text-sm focus:outline-none transition-colors w-full ${
    hasError
      ? 'border-red-400 bg-red-50 focus:border-red-500'
      : 'border-gray-200 focus:border-red-400'
  }`;
}

// ─────────────────────────────────────────────────────────────────────────────

export default function ProductForm({ initial }: ProductFormProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const popupFileRef = useRef<HTMLInputElement>(null);
  const [categories, setCategories] = useState<CategoryDoc[]>([]);

  useEffect(() => {
    fetch('/api/categorias').then(r => r.json()).then(setCategories).catch(() => {});
  }, []);

  const [form, setForm] = useState<FormProduct>({
    name: initial?.name ?? '',
    category: initial?.category ?? '',
    price: initial?.price ?? 0,
    purchaseCost: initial?.purchaseCost ?? undefined,
    description: initial?.description ?? '',
    images: initial?.images ?? [],
    variantGroups: initial?.variantGroups ?? [],
    active: initial?.active !== false,
    freeShipping: initial?.freeShipping ?? false,
    soldOut: initial?.soldOut ?? false,
    showPopup: initial?.showPopup ?? false,
    popupImage: initial?.popupImage ?? '',
    stock: initial?.stock ?? null,
    stockTracked: initial?.stockTracked ?? !initial?.id,
    variantStock: initial?.variantStock ?? {},
    lastUnits: initial?.lastUnits ?? false,
  });

  const [groupInputs, setGroupInputs] = useState<{ name: string; optionsStr: string }[]>(
    () => initial?.id
      ? (initial.variantGroups ?? []).map(g => ({ name: g.name, optionsStr: g.options.join(', ') }))
      : DEFAULT_CAMISETA_GROUPS
  );

  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingPopup, setUploadingPopup] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState('');
  const [dragImgIndex, setDragImgIndex] = useState<number | null>(null);
  const [dragImgOver, setDragImgOver] = useState<number | null>(null);
  const [rotatingIndex, setRotatingIndex] = useState<number | null>(null);

  const formErrors = validateForm(form, categories.map(c => c.slug));
  const groupErrors = getGroupErrors(groupInputs);
  const hasFormErrors = Object.keys(formErrors).length > 0;
  const hasGroupErrors = groupErrors.some(e => e !== null);

  function setField<K extends keyof FormProduct>(key: K, value: FormProduct[K]) {
    setForm(prev => ({ ...prev, [key]: value }));
  }

  function touch(field: string) {
    setTouched(prev => new Set([...prev, field]));
  }

  function showError(field: keyof FormErrors): boolean {
    return submitAttempted || touched.has(field);
  }

  // ── Imágenes ──────────────────────────────────────────────────────────────
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setUploading(true);
    setApiError('');
    try {
      const urls: string[] = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        
        let data: { url?: string; error?: string } = {};
        if (res.ok) {
          data = await res.json();
          if (data.url) urls.push(data.url);
        } else {
          try {
            data = await res.json();
          } catch {}
          throw new Error(data.error || 'Error subiendo imagen (servidor respondió con error)');
        }
      }
      setField('images', [...form.images, ...urls]);
      touch('images');
    } catch (err: unknown) {
      setApiError(err instanceof Error ? err.message : 'Error subiendo imagen');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeImage(index: number) {
    const result = await Swal.fire({
      title: '¿Eliminar imagen?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    });
    if (!result.isConfirmed) return;
    setField('images', form.images.filter((_, i) => i !== index));
    touch('images');
  }

  async function rotateImage(index: number, direction: 'left' | 'right') {
    setRotatingIndex(index);
    try {
      const res = await fetch('/api/rotate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: form.images[index], direction }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Error rotando imagen');
      const newImages = [...form.images];
      newImages[index] = data.url;
      setField('images', newImages);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Error rotando imagen');
    } finally {
      setRotatingIndex(null);
    }
  }

  function moveImage(from: number, to: number) {
    const imgs = [...form.images];
    const [item] = imgs.splice(from, 1);
    imgs.splice(to, 0, item);
    setField('images', imgs);
  }

  async function handlePopupFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPopup(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Error subiendo imagen');
      setField('popupImage', data.url);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Error subiendo imagen del popup');
    } finally {
      setUploadingPopup(false);
      if (popupFileRef.current) popupFileRef.current.value = '';
    }
  }

  // ── Grupos de variantes ───────────────────────────────────────────────────
  function addGroup() {
    setGroupInputs(prev => [...prev, { name: '', optionsStr: '' }]);
  }

  function removeGroup(index: number) {
    setGroupInputs(prev => prev.filter((_, i) => i !== index));
  }

  function updateGroup(index: number, field: 'name' | 'optionsStr', value: string) {
    setGroupInputs(prev => prev.map((g, i) => i === index ? { ...g, [field]: value } : g));
  }

  function parseGroups(): VariantGroup[] {
    return groupInputs
      .filter(g => g.name.trim())
      .map(g => {
        const seen = new Set<string>();
        const options = parseOptions(g.optionsStr).filter(o => {
          const key = o.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return { name: g.name.trim(), options };
      });
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitAttempted(true);
    if (hasFormErrors || hasGroupErrors) return;

    setSaving(true);
    setApiError('');
    try {
      const isEdit = !!initial?.id;
      const groups = parseGroups();
      const vKeys = listVariantKeys(groups);
      let nextVariantStock: Record<string, number> | undefined = undefined;
      if (form.stockTracked && vKeys.length > 0) {
        nextVariantStock = {};
        for (const k of vKeys) {
          nextVariantStock[k] = Math.max(0, Math.floor(Number(form.variantStock?.[k] ?? 0)));
        }
      }
      // En edición, el stock solo se envía si el usuario lo cambió: evita pisar descuentos de pedidos que entraron mientras editaba.
      const stockUnchanged = isEdit
        && (form.stock ?? null) === (initial!.stock ?? null)
        && !!form.stockTracked === !!initial!.stockTracked
        && JSON.stringify(nextVariantStock ?? {}) === JSON.stringify(initial!.variantStock ?? {});
      const payload: Record<string, unknown> = {
        ...form,
        price: Number(form.price),
        purchaseCost: Number(form.purchaseCost),
        variantGroups: groups,
        ...(nextVariantStock ? { variantStock: nextVariantStock, stock: sumVariantStock(nextVariantStock) } : {}),
      };
      if (stockUnchanged) {
        delete payload.stock;
        delete payload.variantStock;
      }
      const res = await fetch(isEdit ? `/api/productos/${initial!.id}` : '/api/productos', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        // 400/409 traen un motivo útil (nombre repetido, categoría inexistente…); el resto, mensaje genérico
        const data = await res.json().catch(() => ({}));
        throw new Error((res.status === 409 || res.status === 400) && data?.error ? data.error : 'Error guardando producto');
      }
      Toast.fire({ icon: 'success', title: 'Producto guardado correctamente' });
      router.push('/admin/productos');
      router.refresh();
    } catch (err: unknown) {
      setApiError(err instanceof Error ? err.message : 'Error desconocido');
      setSaving(false);
    }
  }

  // "Eliminar" oculta el producto de la tienda (active=false); no borra el documento ni afecta pedidos.
  async function handleDelete() {
    const result = await Swal.fire({
      title: '¿Eliminar este producto?',
      text: 'Se ocultará de la tienda. No se borra de la base de datos y los pedidos existentes no cambian.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
    });
    if (!result.isConfirmed) return;
    setSaving(true);
    setApiError('');
    try {
      const res = await fetch(`/api/productos/${initial!.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: false }),
      });
      if (!res.ok) throw new Error('No se pudo eliminar el producto');
      Toast.fire({ icon: 'success', title: 'Producto eliminado (oculto de la tienda)' });
      router.push('/admin/productos');
      router.refresh();
    } catch (err: unknown) {
      setApiError(err instanceof Error ? err.message : 'Error desconocido');
      setSaving(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6 max-w-2xl">

      {apiError && (
        <p className="bg-red-50 border border-red-200 text-brand-700 text-sm px-4 py-3 rounded-lg">{apiError}</p>
      )}

      {/* Nombre */}
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between">
          <label htmlFor="field-name" className="text-xs uppercase tracking-widest text-gray-500 font-medium">Nombre</label>
          <span className={`text-[10px] ${form.name.length > 90 ? 'text-amber-500' : 'text-gray-300'}`}>
            {form.name.length} / 100
          </span>
        </div>
        <input
          id="field-name"
          data-testid="pf-name"
          value={form.name}
          onChange={e => setField('name', e.target.value)}
          onBlur={() => touch('name')}
          className={inputClass(showError('name') && !!formErrors.name)}
          placeholder="Ej: Producto Clásico"
          maxLength={100}
        />
        {showError('name') && <FieldError msg={formErrors.name} />}
      </div>

      {/* Categoría + Precio + Costo */}
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="field-category" className="text-xs uppercase tracking-widest text-gray-500 font-medium">Categoría</label>
          <select
            id="field-category"
            data-testid="pf-category"
            value={form.category}
            onChange={e => setField('category', e.target.value)}
            onBlur={() => touch('category')}
            className={inputClass(showError('category') && !!formErrors.category).replace('px-4', 'px-3')}
          >
            <option value="">— Seleccionar —</option>
            {categories.map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}
          </select>
          {showError('category') && <FieldError msg={formErrors.category} />}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="field-price" className="text-xs uppercase tracking-widest text-gray-500 font-medium">Precio (COP)</label>
          <input
            type="number"
            min={0}
            id="field-price"
            data-testid="pf-price"
            value={form.price || ''}
            onChange={e => setField('price', Number(e.target.value))}
            onBlur={() => touch('price')}
            className={inputClass(showError('price') && !!formErrors.price)}
            placeholder="55000"
          />
          {showError('price') && <FieldError msg={formErrors.price} />}
        </div>
      </div>

      {/* Costo de compra */}
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between">
          <label htmlFor="field-cost" className="text-xs uppercase tracking-widest text-gray-500 font-medium">Costo de compra — Proveedor (COP)</label>
          <span className="text-[10px] text-brand-600 font-medium">obligatorio · solo visible en el admin</span>
        </div>
        <div className="relative flex flex-wrap items-center gap-3">
          <input
            type="number"
            min={0}
            id="field-cost"
            data-testid="pf-cost"
            value={form.purchaseCost ?? ''}
            onChange={e => setField('purchaseCost', e.target.value === '' ? undefined : Number(e.target.value))}
            onBlur={() => touch('purchaseCost')}
            className={`${inputClass(showError('purchaseCost') && !!formErrors.purchaseCost)} max-w-xs`}
            placeholder="Ej: 35000"
          />
          {form.purchaseCost !== undefined && form.price > 0 && (
            <span className="text-xs text-green-600 font-semibold">
              Margen: {Math.round(((form.price - form.purchaseCost) / form.price) * 100)}% · Ganancia: ${(form.price - form.purchaseCost).toLocaleString('es-CO')}
            </span>
          )}
        </div>
        {showError('purchaseCost') && <FieldError msg={formErrors.purchaseCost} />}
        <p className="text-[10px] text-gray-400">Usado para calcular la rentabilidad real por equipo en el dashboard</p>
      </div>

      {/* Descripción */}
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between">
          <label htmlFor="field-description" className="text-xs uppercase tracking-widest text-gray-500 font-medium">Descripción</label>
          <span className={`text-[10px] tabular-nums ${
            form.description.length > DESC_MAX
              ? 'text-red-500 font-semibold'
              : form.description.length > DESC_MAX * 0.85
              ? 'text-amber-500'
              : 'text-gray-300'
          }`}>
            {form.description.length} / {DESC_MAX}
          </span>
        </div>
        <textarea
          rows={3}
          id="field-description"
          data-testid="pf-description"
          value={form.description}
          onChange={e => setField('description', e.target.value)}
          onBlur={() => touch('description')}
          className={`${inputClass(showError('description') && !!formErrors.description)} resize-none`}
          placeholder="Descripción corta del producto..."
        />
        {showError('description') && <FieldError msg={formErrors.description} />}
      </div>

      {/* Grupos de variantes */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <label className="text-xs uppercase tracking-widest text-gray-500 font-medium">Variantes</label>
            {submitAttempted && hasGroupErrors && (
              <span className="text-[10px] text-red-500 font-medium">— corrige los errores</span>
            )}
          </div>
          <button type="button" onClick={addGroup}
            className="text-xs text-brand-600 hover:text-brand-700 font-semibold transition-colors">
            + Agregar grupo
          </button>
        </div>

        {groupInputs.length === 0 && (
          <p className="text-xs text-gray-400 italic">Sin variantes — ej. Talla, Color, Material</p>
        )}

        {groupInputs.map((g, i) => {
          const err = groupErrors[i];
          const dupes = getDuplicateOptions(g.optionsStr);
          const showGrpErr = submitAttempted || g.name.trim() !== '' || g.optionsStr.trim() !== '';
          const opts = parseOptions(g.optionsStr);

          return (
            <div key={i} className={`border rounded-xl p-4 flex flex-col gap-3 transition-colors ${
              showGrpErr && err ? 'border-red-300 bg-red-50/30' : 'border-gray-200'
            }`}>
              <div className="flex items-start gap-2">
                <div className="flex-1 flex flex-col gap-1">
                  <label htmlFor={`group-${i}-name`} className="text-[10px] uppercase tracking-widest text-gray-400">Nombre del grupo</label>
                  <datalist id="variant-group-suggestions">
                    <option value="Corte" />
                    <option value="Talla" />
                    <option value="Color" />
                  </datalist>
                  <input
                    id={`group-${i}-name`}
                    list="variant-group-suggestions"
                    value={g.name}
                    onChange={e => updateGroup(i, 'name', e.target.value)}
                    placeholder="Corte, Talla o Color"
                    className={`border rounded-lg px-3 py-2 text-sm focus:outline-none transition-colors ${
                      showGrpErr && err?.name
                        ? 'border-red-400 bg-red-50 focus:border-red-500'
                        : 'border-gray-200 focus:border-red-400'
                    }`}
                  />
                  {showGrpErr && <FieldError msg={err?.name} />}
                </div>
                <button type="button" onClick={() => removeGroup(i)}
                  className="mt-6 w-8 h-8 flex items-center justify-center text-gray-300 hover:text-red-500 transition-colors shrink-0"
                  title="Eliminar grupo">×</button>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor={`group-${i}-options`} className="text-[10px] uppercase tracking-widest text-gray-400">
                  Opciones <span className="normal-case">(separadas por coma)</span>
                </label>
                <input
                  id={`group-${i}-options`}
                  value={g.optionsStr}
                  onChange={e => updateGroup(i, 'optionsStr', e.target.value)}
                  placeholder="Ej: S, M, L, XL, XXL"
                  className={`border rounded-lg px-3 py-2 text-sm focus:outline-none transition-colors ${
                    showGrpErr && err?.options
                      ? 'border-red-400 bg-red-50 focus:border-red-500'
                      : 'border-gray-200 focus:border-red-400'
                  }`}
                />
                {showGrpErr && <FieldError msg={err?.options} />}

                {opts.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {opts.map((opt, j) => {
                      const isDupe = dupes.has(opt.toLowerCase());
                      return (
                        <span key={j} className={`px-2 py-0.5 text-[10px] rounded flex items-center gap-1 ${
                          isDupe
                            ? 'bg-amber-100 text-amber-700 border border-amber-300'
                            : 'bg-gray-100 text-gray-600'
                        }`}>
                          {opt}
                          {isDupe && <span title="Duplicada — se ignorará">⚠</span>}
                        </span>
                      );
                    })}
                    {dupes.size > 0 && (
                      <p className="w-full text-[10px] text-amber-600 mt-0.5">
                        Las opciones duplicadas se eliminarán al guardar.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Imágenes */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <div className="flex items-center gap-2">
            <label className="text-xs uppercase tracking-widest text-gray-500 font-medium">Imágenes</label>
            {form.images.length > 0 && (
              <span className="text-xs text-gray-400">La primera es la principal</span>
            )}
          </div>
          {form.images.length > 0 && (
            <span className="text-[10px] text-gray-400">{form.images.length} {form.images.length === 1 ? 'imagen' : 'imágenes'}</span>
          )}
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {form.images.map((url, i) => (
            <div
              key={url + i}
              data-testid="pf-image"
              draggable
              onDragStart={() => setDragImgIndex(i)}
              onDragEnter={() => setDragImgOver(i)}
              onDragOver={e => e.preventDefault()}
              onDrop={() => {
                if (dragImgIndex !== null && dragImgIndex !== i) moveImage(dragImgIndex, i);
                setDragImgIndex(null);
                setDragImgOver(null);
              }}
              onDragEnd={() => { setDragImgIndex(null); setDragImgOver(null); }}
              className={`relative group aspect-square rounded-xl overflow-hidden bg-gray-100 cursor-grab active:cursor-grabbing transition-all ${
                dragImgIndex === i
                  ? 'opacity-40 ring-2 ring-red-300'
                  : dragImgOver === i && dragImgIndex !== null
                  ? 'ring-2 ring-red-500'
                  : ''
              }`}
            >
              <Image src={url} alt={`imagen ${i + 1}`} fill sizes="25vw" className="object-cover pointer-events-none" />
              {i === 0 && (
                <span className="absolute top-1.5 left-1.5 bg-brand-600 text-white text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full font-semibold pointer-events-none">
                  Principal
                </span>
              )}
              <div className="absolute inset-0 bg-black/10 sm:bg-black/50 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                {rotatingIndex === i ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                    <span className="text-white text-xs">Rotando...</span>
                  </div>
                ) : (
                  <>
                    <button type="button" onClick={() => removeImage(i)} title="Eliminar"
                      className="absolute top-1 right-1 w-6 h-6 bg-brand-600 hover:bg-brand-700 rounded-full flex items-center justify-center text-white transition-colors text-xs shadow z-10">×</button>
                    
                    <button type="button" onClick={() => rotateImage(i, 'left')} title="Girar izquierda"
                      className="absolute bottom-1 left-1 w-6 h-6 bg-white/90 hover:bg-white rounded-full flex items-center justify-center text-gray-700 transition-colors text-xs shadow z-10">↺</button>
                    
                    <button type="button" onClick={() => rotateImage(i, 'right')} title="Girar derecha"
                      className="absolute bottom-1 right-1 w-6 h-6 bg-white/90 hover:bg-white rounded-full flex items-center justify-center text-gray-700 transition-colors text-xs shadow z-10">↻</button>

                    <div className="absolute inset-0 flex items-center justify-center gap-1 pointer-events-none">
                      {i > 0 && (
                        <button type="button" onClick={() => moveImage(i, i - 1)} title="Mover izquierda"
                          className="w-6 h-6 bg-white/90 hover:bg-white rounded-full flex items-center justify-center text-gray-700 transition-colors pointer-events-auto shadow text-xs">←</button>
                      )}
                      {i < form.images.length - 1 && (
                        <button type="button" onClick={() => moveImage(i, i + 1)} title="Mover derecha"
                          className="w-6 h-6 bg-white/90 hover:bg-white rounded-full flex items-center justify-center text-gray-700 transition-colors pointer-events-auto shadow text-xs">→</button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}

          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
            className={`aspect-square rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1 transition-colors disabled:opacity-50 ${
              showError('images') && formErrors.images
                ? 'border-red-300 text-red-400 hover:border-red-400'
                : 'border-gray-200 text-gray-400 hover:border-red-400 hover:text-red-400'
            }`}>
            {uploading ? <span className="text-xs">Subiendo...</span> : (
              <>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" />
                </svg>
                <span className="text-[10px] uppercase tracking-wide font-medium">Añadir</span>
              </>
            )}
          </button>
        </div>

        {showError('images') && <FieldError msg={formErrors.images} />}

        <input data-testid="pf-file" ref={fileRef} type="file" accept="image/*" multiple className="hidden"
          onChange={handleFileChange} disabled={uploading} />
      </div>

      {/* Visibilidad + Envío gratis */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between border border-gray-200 rounded-xl px-4 py-3">
          <div>
            <p className="text-sm font-medium text-black">Visible en la tienda</p>
            <p className="text-xs text-gray-400 mt-0.5">
              {form.active ? 'El producto aparece en el catálogo' : 'El producto está oculto para los clientes'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setField('active', !form.active)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              form.active ? 'bg-brand-600' : 'bg-gray-200'
            }`}
            aria-label="Toggle visibilidad"
          >
            <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
              form.active ? 'translate-x-6' : 'translate-x-1'
            }`} />
          </button>
        </div>

        <div className="flex items-center justify-between border border-gray-200 rounded-xl px-4 py-3">
          <div>
            <p className="text-sm font-medium text-black">Envío gratis</p>
            <p className="text-xs text-gray-400 mt-0.5">
              {form.freeShipping
                ? 'Este producto tiene envío gratis a todo Colombia'
                : 'Se cobra el envío según el departamento del cliente'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setField('freeShipping', !form.freeShipping)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              form.freeShipping ? 'bg-green-500' : 'bg-gray-200'
            }`}
            aria-label="Toggle envío gratis"
          >
            <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
              form.freeShipping ? 'translate-x-6' : 'translate-x-1'
            }`} />
          </button>
        </div>

        <div className="flex items-center justify-between border border-gray-200 rounded-xl px-4 py-3">
          <div>
            <p className="text-sm font-medium text-black">Producto agotado</p>
            <p className="text-xs text-gray-400 mt-0.5">
              {form.soldOut
                ? 'Se muestra como agotado y no se puede agregar al carrito'
                : 'El producto está disponible para comprar'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setField('soldOut', !form.soldOut)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              form.soldOut ? 'bg-gray-700' : 'bg-gray-200'
            }`}
            aria-label="Toggle agotado"
          >
            <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
              form.soldOut ? 'translate-x-6' : 'translate-x-1'
            }`} />
          </button>
        </div>

        <div className={`border rounded-xl px-4 py-3 flex items-center justify-between transition-colors ${
          form.lastUnits ? 'border-orange-200 bg-orange-50/30' : 'border-gray-200'
        }`}>
          <div>
            <p className="text-sm font-medium text-black">Últimas unidades</p>
            <p className="text-xs text-gray-400 mt-0.5">
              {form.lastUnits
                ? 'Muestra badge de urgencia "Últimas unidades" en la tarjeta'
                : 'Sin badge de urgencia'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setField('lastUnits', !form.lastUnits)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              form.lastUnits ? 'bg-orange-500' : 'bg-gray-200'
            }`}
            aria-label="Toggle últimas unidades"
          >
            <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
              form.lastUnits ? 'translate-x-6' : 'translate-x-1'
            }`} />
          </button>
        </div>

        {/* Stock control */}
        <div className={`border rounded-xl overflow-hidden transition-colors ${
          form.stockTracked ? 'border-blue-200 bg-blue-50/20' : 'border-gray-200'
        }`}>
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="text-sm font-medium text-black">Controlar stock</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {form.stockTracked
                  ? 'Se descuenta stock automáticamente al confirmar pedidos'
                  : 'El stock no se controla para este producto'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setField('stockTracked', !form.stockTracked)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                form.stockTracked ? 'bg-blue-500' : 'bg-gray-200'
              }`}
              aria-label="Toggle stock tracking"
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                form.stockTracked ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>
          {form.stockTracked && (() => {
            const vKeys = listVariantKeys(parseGroups());
            if (vKeys.length > 0) {
              const total = vKeys.reduce((acc, k) => acc + Math.max(0, Math.floor(Number(form.variantStock?.[k] ?? 0))), 0);
              return (
                <div className="px-4 pb-4 border-t border-blue-100 pt-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-widest text-blue-600 font-medium">
                      Stock por combinación ({vKeys.length})
                    </span>
                    <span className="text-xs font-semibold text-blue-700">
                      Total: {total} uds
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {vKeys.map((k) => {
                      const label = k.split('|').map(p => p.split(':')[1] || p).join(' · ');
                      const val = form.variantStock?.[k] ?? 0;
                      return (
                        <div key={k} className="flex items-center justify-between gap-2 bg-white border border-blue-100 rounded-lg px-3 py-1.5">
                          <span className="text-xs text-gray-700 font-medium truncate">{label}</span>
                          <input
                            type="number"
                            min={0}
                            value={val}
                            onChange={e => {
                              const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                              setForm(prev => {
                                const nextMap = { ...(prev.variantStock ?? {}), [k]: n };
                                return { ...prev, variantStock: nextMap, stock: sumVariantStock(nextMap) };
                              });
                            }}
                            className="border border-gray-200 rounded px-2 py-1 text-sm w-20 text-right focus:outline-none focus:border-blue-400"
                          />
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-blue-400">Las combinaciones en 0 se bloquean en la tienda. Con ≤ 3 se muestra alerta de últimas unidades.</p>
                </div>
              );
            }
            return (
              <div className="px-4 pb-4 border-t border-blue-100 pt-3">
                <label htmlFor="field-stock" className="text-[10px] uppercase tracking-widest text-blue-600 font-medium block mb-1.5">
                  Unidades disponibles
                </label>
                <input
                  type="number"
                  min={0}
                  id="field-stock"
                  data-testid="pf-stock"
                  value={form.stock ?? ''}
                  onChange={e => setField('stock', e.target.value === '' ? null : Math.max(0, Number(e.target.value)))}
                  className="border border-blue-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400 w-32"
                  placeholder="0"
                />
                <p className="text-[10px] text-blue-400 mt-1">Al llegar a 0 el producto se marcará como agotado</p>
              </div>
            );
          })()}
        </div>

        <div className={`border rounded-xl overflow-hidden transition-colors ${
          form.showPopup ? 'border-amber-200 bg-amber-50/30' : 'border-gray-200'
        }`}>
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="text-sm font-medium text-black">Mostrar aviso al agregar al carrito</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {form.showPopup
                  ? 'Se mostrará un popup con imagen antes de confirmar'
                  : 'El producto se agrega al carrito sin aviso previo'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setField('showPopup', !form.showPopup)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                form.showPopup ? 'bg-amber-500' : 'bg-gray-200'
              }`}
              aria-label="Toggle popup"
            >
              <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                form.showPopup ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>

          {form.showPopup && (
            <div className="px-4 pb-4 border-t border-amber-100 pt-3 flex flex-col gap-3">
              <p className="text-xs text-amber-700 font-medium">Imagen del popup</p>

              {form.popupImage ? (
                <div className="flex flex-col gap-2">
                  <div className="relative w-full max-w-xs aspect-[4/3] rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
                    <Image src={form.popupImage} alt="Imagen del popup" fill sizes="320px" className="object-cover" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => popupFileRef.current?.click()}
                      disabled={uploadingPopup}
                      className="text-xs border border-gray-200 hover:border-black text-gray-600 hover:text-black px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                    >
                      {uploadingPopup ? 'Subiendo...' : 'Cambiar imagen'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setField('popupImage', '')}
                      className="text-xs text-red-500 hover:text-brand-700 transition-colors"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => popupFileRef.current?.click()}
                  disabled={uploadingPopup}
                  className="w-full max-w-xs aspect-[4/3] rounded-xl border-2 border-dashed border-amber-300 flex flex-col items-center justify-center gap-2 text-amber-500 hover:border-amber-500 transition-colors disabled:opacity-50"
                >
                  {uploadingPopup ? (
                    <span className="text-xs">Subiendo...</span>
                  ) : (
                    <>
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" />
                      </svg>
                      <span className="text-xs font-medium">Subir imagen del popup</span>
                      <span className="text-[10px] text-amber-400">Recomendado: 800×600 px</span>
                    </>
                  )}
                </button>
              )}

              <input
                ref={popupFileRef}
                data-testid="pf-popup-file"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePopupFileChange}
                disabled={uploadingPopup}
              />
            </div>
          )}
        </div>
      </div>

      {/* Botones */}
      <div className="flex items-center gap-3 pt-2">
        <button type="submit" data-testid="pf-submit" disabled={saving || uploading}
          className="bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white px-6 py-2.5 rounded-full text-sm font-semibold transition-colors">
          {saving ? 'Guardando...' : initial?.id ? 'Guardar cambios' : 'Crear producto'}
        </button>
        {initial?.id && initial.active !== false && (
          <button type="button" data-testid="pf-delete" onClick={handleDelete} disabled={saving}
            className="ml-auto border border-red-200 text-brand-600 hover:border-brand-600 hover:bg-red-50 disabled:opacity-50 px-6 py-2.5 rounded-full text-sm font-medium transition-colors">
            Eliminar
          </button>
        )}
        <button type="button" onClick={() => router.push('/admin/productos')}
          className="border border-gray-200 text-gray-600 hover:border-black px-6 py-2.5 rounded-full text-sm font-medium transition-colors">
          Cancelar
        </button>
        {submitAttempted && (hasFormErrors || hasGroupErrors) && (
          <p className="text-xs text-red-500">Revisa los campos marcados</p>
        )}
      </div>

    </form>
  );
}
