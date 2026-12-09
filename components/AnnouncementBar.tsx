import CrownIcon from './CrownIcon';

interface Props {
  text?: string;
  enabled?: boolean;
}

const DEFAULT_TEXT = 'Colección Oficial · Envíos a toda Colombia · Pago Seguro con Bold · Productos Originales';

export default function AnnouncementBar({ text = DEFAULT_TEXT, enabled = true }: Props) {
  if (!enabled) return null;
  const content = text.replace(/\s*·\s*/g, '  •  ') + '  •';
  return (
    <div className="relative bg-black text-white overflow-hidden py-2.5 select-none" aria-hidden="true">
      <div className="absolute left-0 inset-y-0 z-10 flex items-center pl-4 pr-6 bg-gradient-to-r from-black via-black to-transparent">
        <CrownIcon className="w-6 h-5 text-gold-500" />
      </div>
      <div className="flex whitespace-nowrap animate-marquee">
        <span className="text-[11px] uppercase tracking-[0.08em] font-medium pr-6">{content}</span>
        <span className="text-[11px] uppercase tracking-[0.08em] font-medium pr-6" aria-hidden="true">{content}</span>
      </div>
    </div>
  );
}
