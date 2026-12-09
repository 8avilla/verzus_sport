export default function CrownIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M3 8l5.5 6L16 3l7.5 11L29 8l-2.5 13h-21L3 8z" />
      <path d="M5.5 21h21" />
      <circle cx="3" cy="7" r="1.4" fill="currentColor" />
      <circle cx="16" cy="2.6" r="1.4" fill="currentColor" />
      <circle cx="29" cy="7" r="1.4" fill="currentColor" />
    </svg>
  );
}
