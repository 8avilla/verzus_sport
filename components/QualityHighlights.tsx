import { BRAND } from '@/lib/brand';

const HIGHLIGHTS = [
  {
    title: 'Cortes reales para hombre y mujer',
    description: 'Cada diseño tiene moldería pensada para el ajuste que prefieres: horma tradicional en hombre y silueta estilizada en mujer.',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
      </svg>
    ),
  },
  {
    title: 'Tela deportiva fresca y liviana',
    description: 'Pensadas para el clima de Colombia: transpirables, cómodas todo el día y con colores nítidos que resisten los lavados.',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
      </svg>
    ),
  },
  {
    title: 'Fotos reales y asesoría directa',
    description: '¿Quieres ver video de la tela o confirmar el tallaje antes de comprar? Nuestro equipo te envía fotos y te asesora por WhatsApp.',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
      </svg>
    ),
  },
];

export default function QualityHighlights() {
  const waVideoUrl = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(
    'Hola Verzus Sport, ¿me pueden compartir un video o fotos de detalle de las camisetas disponibles?'
  )}`;

  return (
    <section className="border-t border-neutral-200 bg-[#f5f6f8] py-16 px-5 sm:px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8c6a1b] mb-1">
              Calidad y respaldo
            </p>
            <h2 className="text-4xl sm:text-5xl uppercase font-extrabold text-[#090b0e] leading-none">
              Compra con total confianza
            </h2>
          </div>
          <a
            href={waVideoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start md:self-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-neutral-300 bg-white hover:border-[#090b0e] text-sm font-semibold text-[#090b0e] transition-colors"
          >
            Pedir video real por WhatsApp
            <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {HIGHLIGHTS.map((item) => (
            <div
              key={item.title}
              className="rounded-xl bg-white border border-neutral-200 p-6 flex flex-col gap-3"
            >
              <div className="w-10 h-10 rounded-lg bg-[#090b0e] text-[#e5d29c] flex items-center justify-center shrink-0">
                {item.icon}
              </div>
              <h3 className="text-base font-bold text-[#090b0e] leading-snug">
                {item.title}
              </h3>
              <p className="text-sm text-neutral-600 leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
