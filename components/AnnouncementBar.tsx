interface Props {
  text?: string;
  enabled?: boolean;
}

const DEFAULT_TEXT = 'Envíos a toda Colombia · Despacho en 24 a 48 horas · Paga con Nequi, PSE o tarjeta por Bold';

export default function AnnouncementBar({ text = DEFAULT_TEXT, enabled = true }: Props) {
  if (!enabled) return null;
  const content = text.replace(/\s*·\s*/g, '  •  ');
  const copies = [0, 1, 2, 3];

  return (
    <div
      role="region"
      aria-label="Anuncio de la tienda"
      className="relative bg-[#090b0e] text-white overflow-hidden py-2.5 select-none border-b border-white/10 hover-pause-marquee"
    >
      <span className="sr-only">{text}</span>
      <div className="pointer-events-none absolute left-0 inset-y-0 z-10 flex items-center pl-4 pr-8 bg-gradient-to-r from-[#090b0e] via-[#090b0e] to-transparent">
        <svg className="w-4 h-4 text-[#c8a44d]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
        </svg>
      </div>
      <div className="pointer-events-none absolute right-0 inset-y-0 z-10 w-8 bg-gradient-to-l from-[#090b0e] to-transparent" aria-hidden="true" />
      <div className="flex w-max whitespace-nowrap animate-marquee" aria-hidden="true">
        {copies.map((idx) => (
          <span
            key={idx}
            className="text-[11px] uppercase tracking-[0.14em] font-medium text-neutral-100 pr-8"
          >
            {content}  •
          </span>
        ))}
      </div>
    </div>
  );
}
