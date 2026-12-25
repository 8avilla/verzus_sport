'use client';

import { useEffect } from 'react';
import { SizeGuideContent, FitTab } from './SizeGuide';

interface SizeGuideModalProps {
  initialFit?: FitTab;
  availableSizes?: string[];
  productName?: string;
  onSelectSize?: (size: string) => void;
  onClose: () => void;
}

export default function SizeGuideModal({
  initialFit = 'hombre',
  availableSizes,
  productName,
  onSelectSize,
  onClose,
}: SizeGuideModalProps) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Guía de tallas"
    >
      <div className="relative bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-3xl max-h-[90dvh] overflow-y-auto p-5 sm:p-7 animate-fade-up">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar guía de tallas"
          className="absolute top-4 right-4 z-10 w-9 h-9 rounded-lg bg-neutral-100 hover:bg-[#090b0e] hover:text-white text-neutral-700 flex items-center justify-center transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="pr-2">
          <SizeGuideContent
            initialFit={initialFit}
            availableSizes={availableSizes}
            productName={productName}
            onSelectSize={
              onSelectSize
                ? (size) => {
                    onSelectSize(size);
                    onClose();
                  }
                : undefined
            }
            compact
          />
        </div>
      </div>
    </div>
  );
}
