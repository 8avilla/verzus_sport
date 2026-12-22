'use client';

import Image from 'next/image';

const MOBILE_COLLAGE = [
  { src: '/images/camiseta_junior_tiburona_hombre_frente.jpg', alt: 'Camiseta Tiburona Junior Hombre' },
  { src: '/images/camiseta_junior_mujer_v2.jpg', alt: 'Camiseta Encaje Junior Mujer' },
  { src: '/images/camiseta_junior_tiburona_mujer_frente.jpg', alt: 'Camiseta Tiburona Junior Mujer' },
  { src: '/images/camiseta_nacional_mujer_v2.jpg', alt: 'Camiseta Encaje Atlético Nacional Mujer' },
];

export default function Hero() {
  function scrollToCatalog() {
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <section className="relative bg-[#090b0e] text-white overflow-hidden min-h-[76dvh] sm:min-h-[82dvh] flex items-end">
      {/* Collage desktop (4 paneles verticales armónicos) */}
      <Image
        src="/images/hero_collage_verzus.jpg"
        alt="Colección Verzus Sport"
        fill
        priority
        sizes="100vw"
        className="hidden sm:block object-cover object-top"
      />

      {/* Collage móvil (grilla 2x2 para mostrar las 4 camisetas sin recortes) */}
      <div className="sm:hidden absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1 bg-[#090b0e]">
        {MOBILE_COLLAGE.map((item) => (
          <div key={item.src} className="relative w-full h-full overflow-hidden">
            <Image
              src={item.src}
              alt={item.alt}
              fill
              priority
              sizes="50vw"
              className="object-cover object-top"
            />
          </div>
        ))}
      </div>

      {/* Degradado inferior para legibilidad sin oscurecer la parte superior */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090b0e] via-[#090b0e]/65 to-transparent"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none hidden sm:block absolute inset-0 bg-gradient-to-r from-[#090b0e]/85 via-[#090b0e]/30 to-transparent"
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-6 pt-32 pb-12 sm:pb-16">
        <div className="max-w-3xl flex flex-col gap-4 animate-fade-in">
          <h1
            className="uppercase font-extrabold text-white leading-[0.92] tracking-tight drop-shadow-sm"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(3rem, 7vw, 6rem)',
            }}
          >
            Camisetas de fútbol con diseño propio
          </h1>

          <p className="text-neutral-200 text-base sm:text-lg max-w-xl leading-relaxed">
            Stock real en Colombia y envío a todo el país en 2 a 5 días.
          </p>

          <div className="pt-2">
            <button
              type="button"
              onClick={scrollToCatalog}
              className="px-8 py-4 rounded-md bg-[#c8a44d] hover:bg-[#d8b55d] text-[#090b0e] text-sm sm:text-base font-bold transition-colors duration-150 cursor-pointer shadow-lg"
            >
              Ver camisetas
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
