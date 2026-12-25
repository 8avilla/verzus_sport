'use client';

import { useState, useRef, useEffect } from 'react';
import Image from 'next/image';

export default function ProductGallery({
  images,
  name,
  freeShipping,
}: {
  images: string[];
  name: string;
  freeShipping?: boolean;
}) {
  const [current, setCurrent] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!lightboxOpen) return;
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxOpen(false);
      else if (e.key === 'ArrowRight' && images.length > 1) {
        setCurrent((i) => (i + 1) % images.length);
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setCurrent((i) => (i - 1 + images.length) % images.length);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxOpen, images.length]);

  if (!images.length) {
    return (
      <div className="aspect-[3/4] rounded-2xl bg-neutral-100 flex items-center justify-center text-neutral-400 text-sm">
        Sin imagen
      </div>
    );
  }

  function prev(e?: React.MouseEvent) {
    e?.stopPropagation();
    setCurrent((i) => (i - 1 + images.length) % images.length);
  }

  function next(e?: React.MouseEvent) {
    e?.stopPropagation();
    setCurrent((i) => (i + 1) % images.length);
  }

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const delta = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(delta) > 40) {
      if (delta > 0) next();
      else prev();
    }
    touchStartX.current = null;
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setOrigin({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Imagen principal con zoom lupa en desktop + clic para abrir Lightbox */}
      <div
        className="group relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#f2f4f7] select-none cursor-zoom-in border border-neutral-200"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseEnter={() => setZoomed(true)}
        onMouseLeave={() => setZoomed(false)}
        onMouseMove={handleMouseMove}
        onClick={() => setLightboxOpen(true)}
      >
        <Image
          key={current}
          src={images[current]}
          alt={`${name} — imagen ${current + 1}`}
          fill
          priority={current === 0}
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover object-top transition-transform duration-200 ease-out"
          style={{
            transform: zoomed ? 'scale(1.75)' : 'scale(1)',
            transformOrigin: `${origin.x}% ${origin.y}%`,
          }}
        />

        {freeShipping && (
          <div className="absolute top-3.5 left-3.5 bg-emerald-600 text-white text-xs font-semibold px-3 py-1 rounded-md shadow-xs">
            Envío gratis
          </div>
        )}

        {/* Botón discreto ampliar (visible en móvil y hover desktop) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(true);
          }}
          aria-label="Ver imagen en pantalla completa"
          className="absolute bottom-3.5 left-3.5 inline-flex items-center gap-1.5 bg-[#090b0e]/75 hover:bg-[#090b0e] text-white backdrop-blur-xs text-xs font-medium px-3 py-1.5 rounded-lg transition-opacity lg:opacity-0 lg:group-hover:opacity-100 cursor-pointer"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m-3-3h6" />
          </svg>
          Ampliar
        </button>

        {/* Contador */}
        {images.length > 1 && (
          <div className="absolute bottom-3.5 right-3.5 bg-[#090b0e]/75 text-white backdrop-blur-xs text-xs font-semibold tabular-nums px-2.5 py-1 rounded-md">
            {current + 1} / {images.length}
          </div>
        )}

        {/* Flechas */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Imagen anterior"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white shadow flex items-center justify-center text-lg font-medium transition-colors cursor-pointer"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Imagen siguiente"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white shadow flex items-center justify-center text-lg font-medium transition-colors cursor-pointer"
            >
              ›
            </button>
          </>
        )}
      </div>

      {/* Miniaturas */}
      {images.length > 1 && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
          {images.map((img, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCurrent(i)}
              aria-label={`Ver imagen ${i + 1}`}
              className={`relative aspect-[3/4] rounded-lg overflow-hidden bg-neutral-100 transition-all duration-150 cursor-pointer ${
                i === current
                  ? 'ring-2 ring-[#090b0e] ring-offset-1'
                  : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Image
                src={img}
                alt={`${name} — miniatura ${i + 1}`}
                fill
                sizes="(max-width: 1024px) 25vw, 10vw"
                className="object-cover object-top"
              />
            </button>
          ))}
        </div>
      )}

      {/* Lightbox en pantalla completa */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#090b0e]/95 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Galería ampliada: ${name}`}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Cerrar vista ampliada"
            className="absolute top-4 right-4 z-20 w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={prev}
                aria-label="Imagen anterior"
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-2xl transition-colors cursor-pointer"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={next}
                aria-label="Imagen siguiente"
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-2xl transition-colors cursor-pointer"
              >
                ›
              </button>
            </>
          )}

          <div
            className="relative w-full max-w-3xl h-[82dvh]"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <Image
              src={images[current]}
              alt={`${name} — ampliada ${current + 1}`}
              fill
              sizes="100vw"
              className="object-contain"
              priority
            />
          </div>

          {images.length > 1 && (
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-white/10 text-white text-xs font-semibold tabular-nums px-3 py-1.5 rounded-full">
              {current + 1} / {images.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
