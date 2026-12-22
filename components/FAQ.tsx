'use client';

import { useState } from 'react';
import Link from 'next/link';

const WA_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '573002493031';
const WA_PAGO_URL = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent('Hola, tuve un problema con mi pago en Verzus Sport. ¿Me pueden ayudar?')}`;

const FAQS = [
  {
    q: '¿Cómo hago mi pedido?',
    a: 'Eliges la camiseta y tu talla, la agregas al carrito y pagas con tarjeta, PSE o Nequi a través de Bold. Apenas se confirma el pago te llega un correo con el resumen.',
  },
  {
    q: '¿Cuánto vale el envío?',
    a: 'El envío cuesta $20.000 a cualquier ciudad o municipio de Colombia, sin importar cuántas camisetas lleves.',
  },
  {
    q: '¿Cuánto se demora en llegar?',
    a: 'Despachamos en 1 a 2 días hábiles. A ciudades principales como Bogotá, Medellín, Cali o Barranquilla suele llegar en 2 a 3 días hábiles; al resto del país entre 3 y 5 días.',
  },
  {
    q: '¿Cómo rastreo mi pedido?',
    a: 'Apenas despachamos te enviamos el número de guía al correo. También puedes ver el estado aquí mismo en "Mi pedido" con el número de tu orden.',
  },
  {
    q: '¿Es seguro pagar en la página?',
    a: 'Sí. Todos los pagos se hacen a través de Bold.co, una pasarela certificada en Colombia. Nosotros nunca vemos ni guardamos los datos de tu tarjeta.',
  },
  {
    q: '¿Qué hago si mi pago falló?',
    a: 'Tu pedido queda guardado y puedes volver a intentarlo desde el carrito sin perder lo que elegiste. Si sigue fallando, escríbenos por WhatsApp y te ayudamos.',
    link: { href: WA_PAGO_URL, label: 'Escribir al WhatsApp' },
  },
  {
    q: '¿Son camisetas oficiales de los equipos?',
    a: 'No. Son diseños propios de Verzus Sport inspirados en los colores de cada equipo, sin afiliación con los clubes.',
  },
  {
    q: '¿Se puede cambiar de talla?',
    a: 'Sí. Si te queda grande o pequeña, tienes 5 días hábiles desde que la recibes para pedir el cambio por WhatsApp (la camiseta debe estar sin usar y con sus etiquetas).',
  },
];

interface FAQItem {
  q: string;
  a: string;
  link?: { href: string; label: string };
}

export default function FAQ() {
  const [open, setOpen] = useState<number | null>(null);
  const faqs = FAQS as FAQItem[];

  return (
    <section id="faq" className="border-t border-neutral-200 bg-[#f5f6f8] py-16 px-5 sm:px-6">
      <div className="max-w-3xl mx-auto">
        <div className="mb-10">
          <h2 className="text-4xl sm:text-5xl uppercase font-extrabold leading-none text-[#090b0e]">
            Preguntas frecuentes
          </h2>
        </div>

        <div className="flex flex-col gap-3">
          {faqs.map((faq, i) => (
            <div
              key={i}
              className={`border rounded-xl px-5 py-4 transition-colors duration-150 ${
                open === i
                  ? 'bg-white border-[#090b0e]'
                  : 'border-neutral-200 bg-white hover:border-neutral-400'
              }`}
            >
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full flex items-center justify-between text-left gap-4 group cursor-pointer"
                aria-expanded={open === i}
              >
                <span className="text-base font-semibold text-[#090b0e] leading-snug">
                  {faq.q}
                </span>
                <span
                  className={`shrink-0 w-6 h-6 flex items-center justify-center rounded-full border transition-transform duration-200 text-sm font-medium leading-none ${
                    open === i
                      ? 'rotate-45 border-[#090b0e] bg-[#090b0e] text-white'
                      : 'border-neutral-300 text-neutral-500 group-hover:border-[#090b0e] group-hover:text-[#090b0e]'
                  }`}
                >
                  +
                </span>
              </button>
              <div
                className={`overflow-hidden transition-[max-height,opacity] duration-200 ease-out ${
                  open === i ? 'max-h-64 opacity-100 mt-3' : 'max-h-0 opacity-0'
                }`}
              >
                <p className="text-sm text-neutral-600 leading-relaxed pt-1">
                  {faq.a}
                </p>
                {faq.link && (
                  <Link
                    href={faq.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 mt-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
                  >
                    {faq.link.label}
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
