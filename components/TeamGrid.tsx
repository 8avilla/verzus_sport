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

  return (
    <section id="equipos" className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-12 pb-4">
      <div className="flex items-end justify-between gap-4 mb-6">
        <h2 className="text-4xl sm:text-5xl uppercase italic font-extrabold text-[#090b0e] leading-none">
          Equipos
        </h2>
        <a
          href="#catalogo"
          className="text-xs font-bold uppercase tracking-[0.16em] text-neutral-500 hover:text-[#090b0e] transition-colors"
        >
          Ver colección →
        </a>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {TEAMS.map((team) => {
          const count = counts[team.slug] ?? 0;
          const imgSrc = `/images/camiseta_${team.slug.replace(/-/g, '_')}.jpg`;
          return (
            <Link
              key={team.slug}
              href={`/equipo/${team.slug}`}
              className="group relative rounded-xl bg-[#0d1016] text-white p-3.5 flex flex-col justify-between min-h-[168px] border border-neutral-800 hover:border-white/40 shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-300 overflow-hidden"
            >
              <div
                className="absolute inset-0 opacity-30 group-hover:opacity-55 transition-opacity duration-300"
                style={{
                  background: `linear-gradient(145deg, ${team.primary} 0%, ${team.secondary}55 60%, #090b0e 100%)`,
                }}
              />
              <div
                className="absolute top-0 left-0 right-0 h-1"
                style={{ backgroundColor: team.primary }}
              />

              <span
                className="pointer-events-none select-none absolute -right-2 -bottom-3 text-6xl font-black italic text-white/[0.06] group-hover:text-white/[0.12] transition-colors leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
                aria-hidden="true"
              >
                {team.name.slice(0, 3).toUpperCase()}
              </span>

              <div className="relative flex items-start justify-between pt-1 z-10">
                <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-white/10 border border-white/15 shadow-lg shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300">
                  <Image
                    src={imgSrc}
                    alt={`Camiseta ${team.name}`}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </div>
                {count > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-black/50 text-white/85 font-bold">
                    {count}
                  </span>
                )}
              </div>

              <div className="relative mt-3 z-10">
                <p
                  className="text-xl font-extrabold italic uppercase tracking-wide text-white group-hover:text-[#e5d29c] transition-colors leading-none"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {team.name}
                </p>
                <p className="text-[11px] text-neutral-300 mt-0.5">{team.city}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
