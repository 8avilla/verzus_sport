'use client';

import { useReportWebVitals } from 'next/web-vitals';
import { getSessionId } from '@/lib/sessionId';

// Se mide una fracción de las sesiones para no inflar la colección `analytics`.
const SAMPLE_RATE = 0.25;

function sampled(): boolean {
  const sid = getSessionId();
  if (!sid) return false;
  let h = 0;
  for (let i = 0; i < sid.length; i++) h = (h * 31 + sid.charCodeAt(i)) >>> 0;
  return (h % 100) / 100 < SAMPLE_RATE;
}

// Referencia estable: useReportWebVitals no debe recibir una función nueva en cada render.
function report(metric: { name: string; value: number; rating?: string; id: string }) {
  if (!sampled()) return;
  const body = JSON.stringify({
    event: 'web_vital',
    sessionId: getSessionId(),
    meta: {
      name: metric.name,
      value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value),
      rating: metric.rating ?? '',
      path: window.location.pathname.replace(/\/[0-9a-f]{24}(?=\/|$)/g, '/[id]'),
    },
  });
  try {
    navigator.sendBeacon('/api/analytics/event', new Blob([body], { type: 'application/json' }));
  } catch {
    /* métricas: nunca deben romper la página */
  }
}

export default function WebVitals() {
  useReportWebVitals(report);
  return null;
}
