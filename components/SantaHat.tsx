// Gorrito de Navidad sobre el logo. Posicionado de forma absoluta dentro de un contenedor `relative`.
export default function SantaHat({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 56"
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
      style={{ left: '-2%', top: '-30%', width: '32%', transform: 'rotate(-14deg)', transformOrigin: 'bottom center' }}
    >
      <path d="M8 44C10 22 24 6 46 6c5 0 8 3 9 7 1 5 0 9 2 14 1 6 1 12 1 17H8z" fill="#d62839" />
      <path d="M8 44C10 22 24 6 46 6c-8 8-14 20-14 38H8z" fill="#b81d2e" opacity="0.55" />
      <rect x="3" y="39" width="58" height="13" rx="6.5" fill="#fff" />
      <rect x="3" y="39" width="58" height="13" rx="6.5" fill="none" stroke="#e8e0f0" strokeWidth="1" />
      <circle cx="54" cy="9" r="6" fill="#fff" stroke="#e8e0f0" strokeWidth="1" />
    </svg>
  );
}
