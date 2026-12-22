const TICKER_ITEMS = [
  'VERZUS SPORT 26/27',
  'DISEÑOS ORIGINALES DE AUTOR',
  'ALTO GRAMAJE',
  'STOCK INMEDIATO EN COLOMBIA',
  'DESPACHO 24–48 HORAS',
  'TALLAS HOMBRE & MUJER',
  'ENVÍO ASEGURADO',
];

export default function SportsTicker() {
  return (
    <div
      className="bg-[#c8a44d] text-[#090b0e] border-y border-[#b28e38] overflow-hidden py-3 select-none hover-pause-marquee"
      aria-hidden="true"
    >
      <div className="flex whitespace-nowrap animate-marquee-ticker">
        {[0, 1].map((dup) => (
          <div key={dup} className="flex items-center shrink-0">
            {TICKER_ITEMS.map((item) => (
              <span
                key={`${dup}-${item}`}
                className="inline-flex items-center gap-4 px-4 text-base sm:text-lg uppercase italic font-extrabold tracking-wider"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <span>{item}</span>
                <span className="text-xs opacity-60">{'///'}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
