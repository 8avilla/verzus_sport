'use client';

import Image from 'next/image';
import { TEAMS } from '@/lib/brand';

const FILTER_CHANGE_EVENT = 'verzus-catalog-filter-change';

interface HeroProps {
  productCount?: number;
}

const SHOWCASE_MAIN = {
  src: '/images/camiseta_junior_tiburona_hombre_frente.jpg',
  alt: 'Camiseta Tiburona Junior corte Hombre',
  label: 'Junior · Hombre',
  filter: { equipo: 'junior', corte: 'Hombre' },
};

const SHOWCASE_STACK = [
  {
    src: '/images/camiseta_nacional_mujer_v2.jpg',
    alt: 'Camiseta Encaje Atlético Nacional corte Mujer',
    label: 'Nacional · Mujer',
    filter: { equipo: 'nacional', corte: 'Mujer' },
  },
  {
    src: '/images/camiseta_junior_mujer_v2.jpg',
    alt: 'Camiseta Encaje Junior corte Mujer',
    label: 'Junior · Mujer',
    filter: { equipo: 'junior', corte: 'Mujer' },
  },
];

export default function Hero({ productCount = 0 }: HeroProps) {
  function scrollToSection(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }

  function applyQuickFilter(updates: { equipo?: string | null; corte?: string | null }) {
    const params = new URLSearchParams(window.location.search);
    params.delete('equipo');
    params.delete('corte');
    params.delete('talla');
    params.delete('q');
    if (updates.equipo) params.set('equipo', updates.equipo);
    if (updates.corte) params.set('corte', updates.corte);

    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}#catalogo`;
    window.history.replaceState(null, '', nextUrl);
    window.dispatchEvent(new Event(FILTER_CHANGE_EVENT));
    scrollToSection('catalogo');
  }

  return (
    <section className="relative bg-[#f7f8fa] text-[#090b0e] overflow-hidden">
      {/* Resplandor editorial sutil (sin ruido visual) */}
      <div
        className="pointer-events-none absolute -top-24 right-0 w-[520px] h-[520px] rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(200,164,77,0.22) 0%, rgba(247,248,250,0) 70%)' }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-6 py-9 sm:py-12 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Columna izquierda: propuesta de valor limpia y atajos directos */}
          <div className="lg:col-span-6 flex flex-col gap-5 animate-fade-in">
            <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-white border border-neutral-200 shadow-2xs text-xs font-semibold text-[#090b0e]">
              <span className="w-2 h-2 rounded-full bg-[#c8a44d]" aria-hidden="true" />
              <span className="uppercase tracking-[0.12em]">Diseño propio</span>
              <span className="text-neutral-300">·</span>
              <span className="text-[#8c6a1b]">Stock real en Colombia</span>
            </div>

            <h1
              className="uppercase font-extrabold text-[#090b0e] leading-[0.92] tracking-tight"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(3rem, 5.4vw, 4.75rem)',
              }}
            >
              Camisetas de fútbol{' '}
              <span className="text-[#a88224] inline-block relative">
                con diseño propio.
                <span
                  className="block h-1 w-full bg-[#c8a44d]/45 rounded-full mt-0.5"
                  aria-hidden="true"
                />
              </span>
            </h1>

            <p className="text-neutral-600 text-base sm:text-lg max-w-lg leading-relaxed">
              Cortes pensados para hombre y mujer en tela deportiva fresca. Despacho inmediato en 24 a 48 horas a todo el país.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToSection('catalogo')}
                className="px-7 py-3.5 rounded-lg bg-[#090b0e] hover:bg-[#181c22] text-white text-sm sm:text-base font-bold transition-all duration-150 cursor-pointer shadow-md active:scale-[0.98] inline-flex items-center gap-2"
              >
                <span>Ver colección</span>
                <span className="text-[#e5d29c]" aria-hidden="true">→</span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('tallas')}
                className="px-6 py-3.5 rounded-lg bg-white hover:border-[#090b0e] border border-neutral-300 text-[#090b0e] text-sm sm:text-base font-semibold transition-colors duration-150 cursor-pointer"
              >
                Guía de tallas
              </button>
            </div>

            {/* Micro-métricas de confianza */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-neutral-600 pt-1">
              {productCount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <strong className="font-bold text-[#090b0e] tabular-nums">{productCount}</strong>
                  <span>diseños activos</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#c8a44d]" aria-hidden="true" />
                <span>Nequi, PSE y Tarjetas</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#c8a44d]" aria-hidden="true" />
                <span>Cambios en 5 días</span>
              </span>
            </div>

            {/* Atajos directos de exploración por equipo y corte */}
            <div className="pt-2 border-t border-neutral-200/80 space-y-2.5">
              <p className="text-[11px] uppercase tracking-[0.16em] text-neutral-500 font-bold">
                Explora rápido
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {TEAMS.map((team) => (
                  <button
                    key={team.slug}
                    type="button"
                    onClick={() => applyQuickFilter({ equipo: team.slug })}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-neutral-200 hover:border-[#090b0e] text-xs sm:text-sm font-semibold text-[#090b0e] shadow-2xs transition-colors cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: team.primary }}
                      aria-hidden="true"
                    />
                    <span>{team.name}</span>
                    <span className="text-neutral-400" aria-hidden="true">→</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => applyQuickFilter({ corte: 'Hombre' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-neutral-200 hover:border-[#090b0e] text-xs sm:text-sm font-semibold text-neutral-700 hover:text-[#090b0e] shadow-2xs transition-colors cursor-pointer"
                >
                  <span>Hombre</span>
                  <span className="text-neutral-400" aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickFilter({ corte: 'Mujer' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white border border-neutral-200 hover:border-[#090b0e] text-xs sm:text-sm font-semibold text-neutral-700 hover:text-[#090b0e] shadow-2xs transition-colors cursor-pointer"
                >
                  <span>Mujer</span>
                  <span className="text-neutral-400" aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          </div>

          {/* Columna derecha: mosaico editorial a plena luz, sin texto ni degradados oscuros encima */}
          <div className="lg:col-span-6 relative">
            <div className="grid grid-cols-12 gap-3 sm:gap-3.5 items-stretch">
              {/* Foto principal izquierda (3:4 vertical) */}
              <button
                type="button"
                onClick={() => applyQuickFilter(SHOWCASE_MAIN.filter)}
                className="group col-span-7 relative aspect-[3/4] rounded-2xl overflow-hidden bg-white border border-neutral-200/90 shadow-lg cursor-pointer text-left"
                aria-label={`Ver camisetas ${SHOWCASE_MAIN.label}`}
              >
                <Image
                  src={SHOWCASE_MAIN.src}
                  alt={SHOWCASE_MAIN.alt}
                  fill
                  priority
                  sizes="(max-width: 1024px) 58vw, 30vw"
                  className="object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
                <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/92 backdrop-blur-xs text-[#090b0e] text-xs font-bold shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#d50032]" aria-hidden="true" />
                  {SHOWCASE_MAIN.label}
                </span>
              </button>

              {/* Dos fotos apiladas a la derecha (Nacional Mujer + Junior Mujer Encaje) */}
              <div className="col-span-5 grid grid-rows-2 gap-3 sm:gap-3.5">
                {SHOWCASE_STACK.map((item) => (
                  <button
                    key={item.src}
                    type="button"
                    onClick={() => applyQuickFilter(item.filter)}
                    className="group relative w-full h-full min-h-[152px] rounded-2xl overflow-hidden bg-white border border-neutral-200/90 shadow-md cursor-pointer text-left"
                    aria-label={`Ver camisetas ${item.label}`}
                  >
                    <Image
                      src={item.src}
                      alt={item.alt}
                      fill
                      priority
                      sizes="(max-width: 1024px) 42vw, 22vw"
                      className="object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/92 backdrop-blur-xs text-[#090b0e] text-[11px] font-bold shadow-sm">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: item.filter.equipo === 'nacional' ? '#00843d' : '#d50032' }}
                        aria-hidden="true"
                      />
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Sello flotante deportivo discreto */}
            <div className="hidden sm:flex items-center gap-2.5 absolute -bottom-3 -left-3 z-10 px-4 py-2.5 rounded-xl bg-[#090b0e] text-white border border-[#c8a44d]/40 shadow-xl">
              <span className="w-2 h-2 rounded-full bg-[#c8a44d] shrink-0" aria-hidden="true" />
              <div className="leading-tight">
                <p className="text-xs font-bold text-[#e5d29c]">Despacho en 24–48 h</p>
                <p className="text-[11px] text-neutral-300">Envío asegurado a toda Colombia</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
