import Link from 'next/link';
import Image from 'next/image';
import { TEAMS } from '@/lib/brand';
import { Product } from '@/types';

interface Props {
  products?: Product[];
}

export default function TeamGrid({ products = [] }: Props) {
  const counts: Record<string, number> = {};
  for (const p of products) {
    counts[p.category] = (counts[p.category] || 0) + 1;
  }

  const gridCols =
    TEAMS.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : TEAMS.length === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';

  return (
    <section id="equipos" className="max-w-7xl mx-auto w-full px-5 sm:px-6 pt-12 pb-2">
      <div className="flex items-end justify-between gap-4 mb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8c6a1b] mb-1">
            Explora por inspiración
          </p>
          <h2 className="text-3xl sm:text-4xl uppercase font-extrabold text-[#090b0e] leading-none">
            Colecciones por equipo
          </h2>
        </div>
        <a
          href="#catalogo"
          className="text-sm font-semibold text-neutral-600 hover:text-[#090b0e] transition-colors shrink-0"
        >
          Ver todo →
        </a>
      </div>

      <div className={`grid ${gridCols} gap-4`}>
        {TEAMS.map((team) => {
          const count = counts[team.slug] ?? 0;
          const imgSrc = `/images/camiseta_${team.slug.replace(/-/g, '_')}.jpg`;
          return (
            <Link
              key={team.slug}
              href={`/equipo/${team.slug}`}
              className="group relative rounded-xl bg-[#0d1016] text-white p-5 flex items-center justify-between gap-4 border border-neutral-800 hover:border-[#c8a44d]/60 shadow-sm hover:shadow-lg transition-all duration-200 overflow-hidden"
            >
              <div
                className="absolute inset-0 opacity-25 group-hover:opacity-45 transition-opacity duration-300"
                style={{
                  background: `linear-gradient(135deg, ${team.primary} 0%, ${team.secondary}40 55%, #090b0e 100%)`,
                }}
                aria-hidden="true"
              />
              <div
                className="absolute top-0 left-0 bottom-0 w-1.5"
                style={{ backgroundColor: team.primary }}
                aria-hidden="true"
              />

              <div className="relative z-10 flex items-center gap-4 min-w-0 pl-1">
                <div className="relative w-16 h-20 rounded-lg overflow-hidden bg-white/10 border border-white/15 shadow-md shrink-0">
                  <Image
                    src={imgSrc}
                    alt={`Camiseta inspirada en ${team.name}`}
                    fill
                    sizes="64px"
                    className="object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-neutral-300">
                    {team.city} · {team.tagline}
                  </p>
                  <p
                    className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white group-hover:text-[#e5d29c] transition-colors leading-none mt-1 truncate"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {team.name}
                  </p>
                  {count > 0 && (
                    <p className="text-xs text-neutral-300 mt-1.5 tabular-nums">
                      {count} {count === 1 ? 'referencia disponible' : 'referencias disponibles'}
                    </p>
                  )}
                </div>
              </div>

              <span className="relative z-10 shrink-0 w-9 h-9 rounded-lg bg-white/10 group-hover:bg-[#c8a44d] text-white group-hover:text-[#090b0e] flex items-center justify-center transition-colors">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
