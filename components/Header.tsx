'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/CartProvider';

const NAV_LINKS = [
  { label: 'Colección', href: '#catalogo' },
  { label: 'Tallas',    href: '#tallas' },
  { label: 'Preguntas', href: '#faq' },
];

export default function Header() {
  const { totalItems, openSidebar } = useCart();
  const pathname = usePathname();
  const isHome = pathname === '/';
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 36);
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const transparentTop = isHome && !scrolled && !menuOpen;

  return (
    <header
      className={`sticky top-0 z-30 text-white transition-colors duration-200 ease-out ${
        transparentTop
          ? 'bg-[#090b0e]'
          : 'bg-[#090b0e]/95 backdrop-blur-md border-b border-white/10 shadow-lg'
      }`}
    >
      <div className="relative max-w-7xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between">
        {/* Marca */}
        <Link
          href="/"
          onClick={(e) => {
            if (isHome) {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="flex items-center gap-2 shrink-0 cursor-pointer select-none transition-opacity duration-200 hover:opacity-85"
        >
          <Image
            src="/images/logo_verzus.svg"
            alt="Verzus Sport"
            height={887}
            width={1774}
            sizes="140px"
            className="h-6 sm:h-7 w-auto brightness-0 invert"
            priority
          />
          <span
            className="text-xl sm:text-2xl italic font-extrabold tracking-wide text-[#c8a44d] leading-none -mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sport
          </span>
        </Link>

        {/* Nav — desktop en una sola línea, >= 13px, sentence case */}
        <nav className="hidden lg:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={isHome ? link.href : `/${link.href}`}
              className="text-sm font-medium text-neutral-200 hover:text-[#e5d29c] transition-colors duration-150 whitespace-nowrap"
            >
              {link.label}
            </a>
          ))}
          <Link
            href="/seguimiento"
            className="text-sm font-medium text-neutral-200 hover:text-[#e5d29c] transition-colors duration-150 whitespace-nowrap"
          >
            Mi pedido
          </Link>
        </nav>

        {/* Derecha: menú móvil + carrito */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="lg:hidden flex flex-col justify-center items-center gap-[5px] w-9 h-9 shrink-0 cursor-pointer"
            aria-label="Abrir menú"
            aria-expanded={menuOpen}
          >
            <span className={`block h-0.5 w-5 bg-white transition-transform duration-200 origin-center ${menuOpen ? 'rotate-45 translate-y-[7px]' : ''}`} />
            <span className={`block h-0.5 w-5 bg-white transition-opacity duration-150 ${menuOpen ? 'opacity-0' : ''}`} />
            <span className={`block h-0.5 w-5 bg-white transition-transform duration-200 origin-center ${menuOpen ? '-rotate-45 -translate-y-[7px]' : ''}`} />
          </button>

          <button
            onClick={openSidebar}
            className="relative flex items-center gap-2 bg-[#c8a44d] hover:bg-[#d8b55d] text-[#090b0e] px-4 py-2 rounded-md text-sm font-bold shrink-0 cursor-pointer transition-colors duration-150 active:scale-95"
            aria-label={`Abrir carrito, ${totalItems} ítems`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z"
              />
            </svg>
            <span className="hidden sm:inline">Carrito</span>
            {totalItems > 0 && (
              <span
                key={totalItems}
                className="bg-[#090b0e] text-[#e5d29c] text-xs font-bold tabular-nums rounded-full min-w-[20px] h-5 px-1 flex items-center justify-center leading-none btn-cart-added"
              >
                {totalItems > 9 ? '9+' : totalItems}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Menú móvil desplegable */}
      {menuOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#090b0e]">
          <nav className="px-5 py-3 flex flex-col">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={isHome ? link.href : `/${link.href}`}
                onClick={() => setMenuOpen(false)}
                className="py-3 text-sm font-medium text-neutral-200 hover:text-[#e5d29c] transition-colors border-b border-white/10"
              >
                {link.label}
              </a>
            ))}
            <Link
              href="/seguimiento"
              onClick={() => setMenuOpen(false)}
              className="py-3 text-sm font-medium text-neutral-200 hover:text-[#e5d29c] transition-colors"
            >
              Mi pedido
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
