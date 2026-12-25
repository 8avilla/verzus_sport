'use client';

import { useState } from 'react';

type Section = { id: string; label: string; content: React.ReactNode };

function AccordionItem({
  section,
  open,
  onToggle,
}: {
  section: Section;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border-b border-neutral-200 last:border-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between py-4 text-left cursor-pointer group"
      >
        <span className="text-sm font-semibold text-[#090b0e] group-hover:text-neutral-700 transition-colors">
          {section.label}
        </span>
        <svg
          className={`w-4 h-4 text-neutral-500 transition-transform duration-200 shrink-0 ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div
        className={`overflow-hidden transition-all duration-300 ease-in-out ${
          open ? 'max-h-96 pb-5' : 'max-h-0'
        }`}
      >
        <div className="text-sm text-neutral-600 leading-relaxed space-y-2">
          {section.content}
        </div>
      </div>
    </div>
  );
}

export default function ProductTabs({ description }: { description?: string }) {
  const [openId, setOpenId] = useState<string | null>('desc');

  const sections: Section[] = [
    {
      id: 'desc',
      label: 'Descripción',
      content: description ? (
        <p>{description}</p>
      ) : (
        <p className="text-neutral-500 italic">Sin descripción disponible.</p>
      ),
    },
    {
      id: 'autenticidad',
      label: 'Sobre la camiseta',
      content: (
        <>
          <p>
            Diseño propio de <strong className="text-[#090b0e]">Verzus Sport</strong> (no oficial, sin afiliación con los clubes).
          </p>
          <p>
            Tela deportiva fresca, resistente y cómoda para usar todo el día o en la cancha. Si dudas con tu talla, usa la calculadora o escríbenos por WhatsApp antes de pedir.
          </p>
        </>
      ),
    },
    {
      id: 'envio',
      label: 'Envíos',
      content: (
        <>
          <p>
            Tenemos stock en Colombia. Despachamos en <strong className="text-[#090b0e]">24 a 48 horas hábiles</strong> y te llega entre{' '}
            <strong className="text-[#090b0e]">2 y 5 días hábiles</strong> según tu ciudad.
          </p>
          <p>Te enviamos el número de guía al correo para que puedas rastrear el paquete.</p>
        </>
      ),
    },
    {
      id: 'garantia',
      label: 'Cambios y garantía',
      content: (
        <p>
          Si necesitas cambiar de talla o hay algún defecto de fábrica, tienes 5 días hábiles desde que recibes tu pedido (la camiseta debe estar sin uso y con sus etiquetas).
        </p>
      ),
    },
  ];

  return (
    <div className="border-t border-neutral-200">
      {sections.map((s) => (
        <AccordionItem
          key={s.id}
          section={s}
          open={openId === s.id}
          onToggle={() => setOpenId((prev) => (prev === s.id ? null : s.id))}
        />
      ))}
    </div>
  );
}
