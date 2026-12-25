'use client';

import { useState, useMemo } from 'react';
import { BRAND } from '@/lib/brand';

export type FitTab = 'hombre' | 'mujer';

const TABLES: Record<FitTab, { label: string; note: string; rows: { talla: string; pecho: string; largo: string; hombros: string }[] }> = {
  hombre: {
    label: 'Hombre',
    note: 'Corte normal, pide la talla que usas siempre.',
    rows: [
      { talla: 'S',   pecho: '91 a 96',   largo: '69', hombros: '42' },
      { talla: 'M',   pecho: '97 a 102',  largo: '71', hombros: '44' },
      { talla: 'L',   pecho: '103 a 109', largo: '73', hombros: '46' },
      { talla: 'XL',  pecho: '110 a 116', largo: '75', hombros: '48' },
      { talla: 'XXL', pecho: '117 a 124', largo: '77', hombros: '50' },
    ],
  },
  mujer: {
    label: 'Mujer',
    note: 'Corte más ajustado en cintura y hombros.',
    rows: [
      { talla: 'XS', pecho: '78 a 83',  largo: '60', hombros: '35' },
      { talla: 'S',  pecho: '84 a 89',  largo: '62', hombros: '37' },
      { talla: 'M',  pecho: '90 a 95',  largo: '64', hombros: '39' },
      { talla: 'L',  pecho: '96 a 102', largo: '66', hombros: '41' },
      { talla: 'XL', pecho: '103 a 110',largo: '68', hombros: '43' },
    ],
  },
};

function estimateSize(fit: FitTab, heightCm: number, weightKg: number, loose: boolean): string {
  const score = (weightKg - 45) * 0.65 + (heightCm - 155) * 0.35 + (loose ? 4 : 0);
  if (fit === 'mujer') {
    if (score < 12) return 'XS';
    if (score < 21) return 'S';
    if (score < 30) return 'M';
    if (score < 39) return 'L';
    return 'XL';
  }
  if (score < 20) return 'S';
  if (score < 29) return 'M';
  if (score < 38) return 'L';
  if (score < 47) return 'XL';
  return 'XXL';
}

interface SizeGuideContentProps {
  initialFit?: FitTab;
  availableSizes?: string[];
  onSelectSize?: (size: string) => void;
  productName?: string;
  compact?: boolean;
}

export function SizeGuideContent({
  initialFit = 'hombre',
  availableSizes,
  onSelectSize,
  productName,
  compact = false,
}: SizeGuideContentProps) {
  const [fit, setFit] = useState<FitTab>(initialFit);
  const [height, setHeight] = useState<number>(initialFit === 'mujer' ? 164 : 175);
  const [weight, setWeight] = useState<number>(initialFit === 'mujer' ? 58 : 74);
  const [preferLoose, setPreferLoose] = useState(false);

  const current = TABLES[fit];
  const recommended = useMemo(
    () => estimateSize(fit, height, weight, preferLoose),
    [fit, height, weight, preferLoose]
  );

  const canApplyRecommended =
    !!onSelectSize && (!availableSizes || availableSizes.includes(recommended));

  function openWhatsApp() {
    const prodSuffix = productName ? ` para "${productName}"` : '';
    window.open(
      `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(
        `Hola, mido ${height}cm y peso ${weight}kg. ¿Me confirman si mi talla ideal${prodSuffix} en Verzus Sport (${current.label}) es ${recommended}?`
      )}`,
      '_blank',
      'noopener,noreferrer',
    );
  }

  return (
    <div className={`flex flex-col ${compact ? 'gap-5' : 'gap-8'}`}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        {compact ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8c6a1b]">
              Asistente de tallaje
            </p>
            <h3
              className="text-3xl uppercase font-extrabold leading-none text-[#090b0e] mt-1"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Guía de tallas
            </h3>
          </div>
        ) : (
          <h2 className="text-4xl sm:text-5xl uppercase font-extrabold leading-none text-[#090b0e]">
            Guía de tallas
          </h2>
        )}

        {/* Control segmentado Hombre / Mujer */}
        <div
          className="inline-flex rounded-lg border border-neutral-300 bg-neutral-100 p-0.5 self-start sm:self-auto"
          role="tablist"
          aria-label="Tipo de corte"
        >
          {(Object.keys(TABLES) as FitTab[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={fit === key}
              onClick={() => setFit(key)}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-colors duration-150 cursor-pointer ${
                fit === key
                  ? 'bg-[#090b0e] text-white'
                  : 'text-neutral-600 hover:text-[#090b0e]'
              }`}
            >
              {TABLES[key].label}
            </button>
          ))}
        </div>
      </div>

      {/* Calculadora de talla */}
      <div className="rounded-xl bg-[#090b0e] text-white p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#e5d29c]">
              ¿Qué talla pedir?
            </p>
            <label className="inline-flex items-center gap-2 text-sm text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={preferLoose}
                onChange={(e) => setPreferLoose(e.target.checked)}
                className="accent-[#c8a44d] w-4 h-4 rounded cursor-pointer"
              />
              <span>Me gusta más suelta</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-neutral-400">Estatura</span>
                <span className="font-semibold text-white tabular-nums">{height} cm</span>
              </div>
              <input
                type="range"
                min={150}
                max={200}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full accent-[#c8a44d] cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-neutral-400">Peso</span>
                <span className="font-semibold text-white tabular-nums">{weight} kg</span>
              </div>
              <input
                type="range"
                min={45}
                max={120}
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="w-full accent-[#c8a44d] cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="md:col-span-4 md:border-l md:border-white/15 md:pl-6 flex flex-col items-center justify-center text-center py-1 gap-2">
          <span className="text-xs text-neutral-400">
            Talla sugerida ({current.label})
          </span>
          <span
            className="text-5xl font-extrabold text-[#e5d29c] leading-none tabular-nums"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {recommended}
          </span>
          {canApplyRecommended && (
            <button
              type="button"
              onClick={() => onSelectSize!(recommended)}
              className="mt-1 px-4 py-2 rounded-lg bg-[#c8a44d] hover:bg-[#d8b55d] text-[#090b0e] text-xs font-bold transition-colors cursor-pointer"
            >
              Usar talla {recommended}
            </button>
          )}
        </div>
      </div>

      <p className="text-sm text-neutral-600">{current.note}</p>

      {/* Tabla de medidas */}
      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-neutral-200 bg-[#090b0e] text-white">
              <th className="text-left px-4 py-3 text-xs sm:text-sm font-semibold text-[#e5d29c]">
                Talla
              </th>
              <th className="text-left px-4 py-3 text-xs sm:text-sm font-semibold text-neutral-200">
                Pecho (cm)
              </th>
              <th className="text-left px-4 py-3 text-xs sm:text-sm font-semibold text-neutral-200">
                Largo (cm)
              </th>
              <th className="text-left px-4 py-3 text-xs sm:text-sm font-semibold text-neutral-200">
                Hombros (cm)
              </th>
            </tr>
          </thead>
          <tbody>
            {current.rows.map((row, i) => {
              const isRec = row.talla === recommended;
              return (
                <tr
                  key={row.talla}
                  className={`border-b border-neutral-100 last:border-0 transition-colors duration-150 ${
                    isRec
                      ? 'bg-[#c8a44d]/15'
                      : i % 2 === 0
                        ? 'bg-white hover:bg-neutral-50'
                        : 'bg-[#f8f9fa] hover:bg-neutral-100/70'
                  }`}
                >
                  <td className="px-4 py-2.5 font-bold text-[#090b0e]">
                    {row.talla}
                    {isRec && (
                      <span className="ml-2 text-xs font-semibold text-[#8c6a1b]">
                        (Sugerida)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-neutral-700">{row.pecho}</td>
                  <td className="px-4 py-2.5 text-neutral-700">{row.largo}</td>
                  <td className="px-4 py-2.5 text-neutral-700">{row.hombros}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Asesoría */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
        <p className="text-sm text-neutral-600 text-center sm:text-left">
          ¿Aún tienes dudas? Escríbenos por WhatsApp y te ayudamos a elegir.
        </p>
        <button
          type="button"
          onClick={openWhatsApp}
          className="shrink-0 btn-brand px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
        >
          Preguntar por WhatsApp
        </button>
      </div>
    </div>
  );
}

export default function SizeGuide() {
  return (
    <section id="tallas" className="border-t border-neutral-200 bg-white py-16 px-5 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <SizeGuideContent />
      </div>
    </section>
  );
}
