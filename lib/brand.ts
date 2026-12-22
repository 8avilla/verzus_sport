export const BRAND = {
  name: 'Verzus Sport',
  shortName: 'Verzus Sport',
  tagline: 'Camisetas de fútbol en Colombia',
  domain: 'sport.verzus.co',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://sport.verzus.co',
  orderPrefix: 'VRZ',
  cartStorageKey: 'verzus-sport-cart',
  adminDefaultEmail: 'admin@sport.verzus.co',
  whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '573002493031',
  logo: '/images/LOGO_VERZUS.png',
  logoSvg: '/images/logo_verzus.svg',
  hero: '/images/hero_collage_verzus.jpg',
  disclaimer: 'Nuestras camisetas son diseños propios de Verzus Sport (no oficiales ni afiliados a los clubes).',
} as const;

export interface TeamInfo {
  slug: string;
  name: string;
  city: string;
  primary: string;
  secondary: string;
  textOnPrimary: string;
  tagline: string;
}

export const TEAMS: TeamInfo[] = [
  {
    slug: 'nacional',
    name: 'Atlético Nacional',
    city: 'Medellín',
    primary: '#00843d',
    secondary: '#ffffff',
    textOnPrimary: '#ffffff',
    tagline: 'Orgullo verdolaga',
  },
  {
    slug: 'junior',
    name: 'Junior',
    city: 'Barranquilla',
    primary: '#d50032',
    secondary: '#002d72',
    textOnPrimary: '#ffffff',
    tagline: 'Furia tiburona',
  },
];

export const TEAM_BY_SLUG: Record<string, TeamInfo> = Object.fromEntries(
  TEAMS.map((t) => [t.slug, t])
);
