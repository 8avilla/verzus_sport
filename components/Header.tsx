'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useCart } from '@/components/CartProvider';
import { BRAND } from '@/lib/brand';

const NAV_LINKS = [
  { label: 'Colección', href: '#catalogo' },
  { label: 'Equipos',   href: '#equipos' },
  { label: 'Tallas',    href: '#tallas' },
  { label: 'Preguntas', href: '#faq' },
];

export default function Header() {
  const { totalItems, openSidebar } = useCart();
  const pathname = usePathname();
  const router = useRouter();
  const isHome = pathname === '/';
  const isTracking = pathname.startsWith('/seguimiento');
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 24);
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  function handleQuickSearch() {
    setMenuOpen(false);
    if (isHome) {
      const searchEl = document.getElementById('catalog-search') as HTMLInputElement | null;
      if (searchEl) {
        searchEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => searchEl.focus(), 350);
        return;
      }
      document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      router.push('/#catalogo');
    }
  }

  const waUrl = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent('Hola Verzus Sport, necesito asesoría para elegir mi camiseta.')}`;

  return (
    <header
      className={`sticky top-0 z-30 bg-white/95 backdrop-blur-md text-[#090b0e] border-b transition-shadow duration-200 ease-out ${
        scrolled || menuOpen
          ? 'border-neutral-200 shadow-sm'
          : 'border-neutral-200/80'
      }`}
    >
      <div className="relative max-w-7xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Marca */}
        <Link
          href="/"
          onClick={(e) => {
            setMenuOpen(false);
            if (isHome) {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="flex items-center gap-2 shrink-0 cursor-pointer select-none transition-opacity duration-200 hover:opacity-80"
        >
          <Image
            src="/images/logo_verzus.svg"
            alt="Verzus Sport"
            height={887}
            width={1774}
            sizes="140px"
            className="h-6 sm:h-7 w-auto"
            priority
          />
          <span
            className="text-xl sm:text-2xl italic font-extrabold tracking-wide text-[#b08924] leading-none -mt-0.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sport
          </span>
        </Link>

        {/* Nav desktop */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Navegación principal">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={isHome ? link.href : `/${link.href}`}
              className="text-sm font-semibold text-neutral-700 hover:text-[#090b0e] transition-colors duration-150 whitespace-nowrap"
            >
              {link.label}
            </a>
          ))}
          <Link
            href="/seguimiento"
            aria-current={isTracking ? 'page' : undefined}
            className={`text-sm font-semibold transition-colors duration-150 whitespace-nowrap ${
              isTracking
                ? 'text-[#090b0e] underline underline-offset-8 decoration-[#c8a44d] decoration-2'
                : 'text-neutral-700 hover:text-[#090b0e]'
            }`}
          >
            Mi pedido
          </Link>
        </nav>

        {/* Acciones derecha: búsqueda rápida + menú móvil + carrito */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleQuickSearch}
            className="flex items-center justify-center w-9 h-9 rounded-lg text-neutral-600 hover:text-[#090b0e] hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Buscar camisetas"
            title="Buscar camisetas"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="lg:hidden flex flex-col justify-center items-center gap-[5px] w-9 h-9 rounded-lg hover:bg-neutral-100 shrink-0 cursor-pointer transition-colors"
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuOpen}
          >
            <span className={`block h-0.5 w-5 bg-[#090b0e] transition-transform duration-200 origin-center ${menuOpen ? 'rotate-45 translate-y-[7px]' : ''}`} />
            <span className={`block h-0.5 w-5 bg-[#090b0e] transition-opacity duration-150 ${menuOpen ? 'opacity-0' : ''}`} />
            <span className={`block h-0.5 w-5 bg-[#090b0e] transition-transform duration-200 origin-center ${menuOpen ? '-rotate-45 -translate-y-[7px]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={openSidebar}
            className="relative flex items-center gap-2 bg-[#090b0e] hover:bg-[#181c22] text-white px-3.5 sm:px-4 py-2 rounded-lg text-sm font-bold shrink-0 cursor-pointer transition-colors duration-150 active:scale-95 shadow-xs"
            aria-label={`Abrir carrito, ${totalItems} ítems`}
          >
            <svg className="w-4 h-4 text-[#e5d29c] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                className="bg-[#c8a44d] text-[#090b0e] text-xs font-extrabold tabular-nums rounded-full min-w-[20px] h-5 px-1 flex items-center justify-center leading-none btn-cart-added"
              >
                {totalItems > 9 ? '9+' : totalItems}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Menú móvil desplegable + backdrop */}
      {menuOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 top-16 bg-black/40 backdrop-blur-[1px] z-20"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="lg:hidden relative z-30 border-t border-neutral-200 bg-white shadow-xl">
            <nav className="px-5 py-3 flex flex-col" aria-label="Menú móvil">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={isHome ? link.href : `/${link.href}`}
                  onClick={() => setMenuOpen(false)}
                  className="py-3.5 text-sm font-semibold text-neutral-700 hover:text-[#090b0e] transition-colors border-b border-neutral-100"
                >
                  {link.label}
                </a>
              ))}
              <Link
                href="/seguimiento"
                onClick={() => setMenuOpen(false)}
                className={`py-3.5 text-sm font-semibold transition-colors border-b border-neutral-100 ${
                  isTracking ? 'text-[#8c6a1b]' : 'text-neutral-700 hover:text-[#090b0e]'
                }`}
              >
                Mi pedido
              </Link>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="py-3.5 text-sm font-bold text-[#8c6a1b] hover:text-[#090b0e] transition-colors flex items-center justify-between"
              >
                <span>Asesoría por WhatsApp</span>
                <span aria-hidden="true">↗</span>
              </a>
            </nav>
          </div>
        </>
      )}
    </header>
  );
}
