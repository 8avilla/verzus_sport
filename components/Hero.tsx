'use client';
import Image from 'next/image';
import CrownIcon from './CrownIcon';

const ic = 'w-5 h-5 shrink-0 text-brand-600';
const CHIPS = [
  {
    label: 'Diseños exclusivos',
    icon: (
      <svg className={ic} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        <path d="M8.5 3L3 6l2 4.5 2-.9V20h10V9.6l2 .9 2-4.5-5.5-3a3.5 3.5 0 01-7 0z" />
      </svg>
    ),
  },
  { label: 'Colección oficial', icon: <CrownIcon className={ic} /> },
  {
    label: 'Envíos a Colombia',
    icon: (
      <svg className={ic} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        <path d="M12 2.8l8 4.2v10l-8 4.2-8-4.2V7l8-4.2zM4 7l8 4.2L20 7M12 11.2v10" />
      </svg>
    ),
  },
  {
    label: 'Pago seguro en línea',
    icon: (
      <svg className={ic} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        <path d="M12 2.7A11.5 11.5 0 013.6 6 11.9 11.9 0 003 9.7c0 5.6 3.8 10.3 9 11.6 5.2-1.3 9-6 9-11.6 0-1.3-.2-2.6-.6-3.7A11.5 11.5 0 0112 2.7zM8.8 12l2.3 2.3 4.2-4.6" />
      </svg>
    ),
  },
];

export default function Hero() {
  function scrollToCatalog() {
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 lg:items-stretch">

      {/* ── Columna texto ── */}
      <div className="flex flex-col gap-6 order-2 lg:order-1">

        {/* Tag */}
        <p className="flex items-center gap-3 text-xs uppercase tracking-[0.28em] text-brand-600 font-semibold">
          <CrownIcon className="w-6 h-5 text-gold-500" />
          Colección oficial
        </p>

        {/* Headline */}
        <h1
          className="text-5xl sm:text-6xl lg:text-7xl leading-[1.02] tracking-tight"
          style={{ fontFamily: 'var(--font-dm-serif)' }}
        >
          <span className="text-black block">Maro Creaciones,</span>
          <span className="italic text-brand-gradient block pb-1">hechas con amor.</span>
          <svg className="w-full max-w-md h-6 -mt-1" viewBox="0 0 420 28" fill="none" aria-hidden="true">
            <path d="M6 20c70-14 170-4 250-6 50-1 90-4 118-6" stroke="#c9a24a" strokeWidth="2" strokeLinecap="round" />
            <path d="M392 14c-5-8-14-4-12 3 1 4 7 7 12 10 5-3 11-6 12-10 2-7-7-11-12-3z" stroke="#c9a24a" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
        </h1>

        {/* Descripción */}
        <p className="text-gray-600 max-w-md leading-relaxed text-base">
          Descubre las creaciones de Maro: diseños exclusivos
          con el sello inconfundible de la marca.
        </p>

        {/* Botón */}
        <div className="flex flex-wrap gap-3">
          <button
            onClick={scrollToCatalog}
            className="btn-brand px-8 py-3.5 rounded-full text-sm font-semibold"
          >
            Ver colección →
          </button>
        </div>

        {/* Tagline */}
        <p
          className="text-xs text-gray-400"
          style={{ fontFamily: 'var(--font-dm-serif)', fontStyle: 'italic' }}
        >
          Pago seguro en línea · Envíos a toda Colombia
        </p>

        {/* Feature chips */}
        <div className="grid grid-cols-2 gap-2">
          {CHIPS.map((chip) => (
            <div
              key={chip.label}
              className="flex items-center gap-3 border border-gold-300 bg-white/60 rounded-full px-5 py-2.5 text-sm text-gray-700 shadow-sm"
            >
              {chip.icon}
              {chip.label}
            </div>
          ))}
        </div>
      </div>

      {/* ── Columna imagen ── */}
      <div className="relative order-1 lg:order-2 w-full rounded-[2rem] overflow-hidden aspect-square lg:self-center gold-frame">
        <Image
          src="/images/portada-maro.jpeg"
          alt="Maro Creaciones"
          fill
          sizes="(min-width: 1280px) 584px, (min-width: 1024px) 45vw, 100vw"
          className="object-cover object-center"
          priority
        />
      </div>

    </section>
  );
}
