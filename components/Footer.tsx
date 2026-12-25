import Link from 'next/link';
import Image from 'next/image';
import { BRAND, TEAMS } from '@/lib/brand';

const PAYMENT_BADGES = ['Nequi', 'PSE', 'Visa / Mastercard', 'Bold'];

export default function Footer() {
  const waUrl = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(
    'Hola Verzus Sport, tengo una consulta sobre las camisetas.'
  )}`;

  return (
    <footer id="contacto" className="bg-[#090b0e] text-white border-t border-white/10 mt-auto">
      <div className="gold-rule" aria-hidden="true" />
      <div className="max-w-7xl mx-auto px-5 sm:px-6 py-12 sm:py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-10 border-b border-white/10">
          {/* Marca */}
          <div className="lg:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2 select-none">
              <Image
                src="/images/logo_verzus.svg"
                alt={BRAND.name}
                height={887}
                width={1774}
                sizes="140px"
                className="h-6 w-auto brightness-0 invert"
              />
              <span
                className="text-xl italic font-extrabold tracking-wide text-[#c8a44d] leading-none -mt-0.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Sport
              </span>
            </Link>
            <p className="text-sm text-neutral-300 leading-relaxed max-w-sm">
              Camisetas de fútbol con diseño propio inspiradas en la pasión colombiana. Stock inmediato y envío asegurado a todo el país.
            </p>
            <p className="text-xs text-neutral-400 leading-relaxed max-w-md">
              {BRAND.disclaimer}
            </p>
          </div>

          {/* Tienda */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs uppercase tracking-[0.16em] text-[#e5d29c] font-bold">
              Tienda
            </h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <Link href="/#catalogo" className="hover:text-white transition-colors">
                  Ver colección
                </Link>
              </li>
              {TEAMS.map((team) => (
                <li key={team.slug}>
                  <Link href={`/equipo/${team.slug}`} className="hover:text-white transition-colors">
                    {team.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/#tallas" className="hover:text-white transition-colors">
                  Guía de tallas
                </Link>
              </li>
              <li>
                <Link href="/seguimiento" className="hover:text-white transition-colors">
                  Rastrear mi pedido
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="hover:text-white transition-colors">
                  Preguntas frecuentes
                </Link>
              </li>
            </ul>
          </div>

          {/* Atención y pagos */}
          <div className="lg:col-span-4 space-y-4">
            <h3 className="text-xs uppercase tracking-[0.16em] text-[#e5d29c] font-bold">
              Atención y pagos seguros
            </h3>
            <p className="text-sm text-neutral-300 leading-relaxed">
              ¿Dudas con tu talla, tu envío o tu pago? Te respondemos directo por WhatsApp.
            </p>
            <div>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#c8a44d] hover:bg-[#d8b55d] text-[#090b0e] text-sm font-bold transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                Escribir por WhatsApp
              </a>
            </div>
            <div className="pt-1 space-y-2">
              <p className="text-xs text-neutral-400">Medios de pago aceptados</p>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_BADGES.map((badge) => (
                  <span
                    key={badge}
                    className="px-2.5 py-1 rounded-md border border-white/15 bg-white/5 text-xs font-medium text-neutral-200"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-400">
          <p>© {new Date().getFullYear()} {BRAND.name}. Todos los derechos reservados.</p>
          <p className="text-center sm:text-right">
            Despacho en 24–48 h · Cambios de talla en 5 días hábiles · Colombia
          </p>
        </div>
      </div>
    </footer>
  );
}
