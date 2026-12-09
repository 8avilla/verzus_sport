'use client';

import { useEffect, useRef } from 'react';

// Nieve sutil de temporada. Canvas fijo, sin interacción, pausado si la pestaña está oculta
// y desactivado si el usuario prefiere menos movimiento.
const COLORS = ['203,184,224', '216,196,232', '236,212,138', '255,255,255'];

interface Flake {
  x: number; y: number; r: number; speed: number;
  drift: number; phase: number; alpha: number; color: string;
}

export default function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, raf = 0, last = 0;
    let flakes: Flake[] = [];

    const make = (initial: boolean): Flake => ({
      x: Math.random() * w,
      y: initial ? Math.random() * h : -10,
      r: 1 + Math.random() * 2.2,
      speed: 18 + Math.random() * 28,       // px/s
      drift: 8 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.4,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    });

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas!.width = w * dpr; canvas!.height = h * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(70, Math.max(24, (w * h) / 22000)));
      flakes = Array.from({ length: count }, () => make(true));
    }

    function frame(t: number) {
      const dt = Math.min((t - last) / 1000 || 0, 0.05);
      last = t;
      ctx!.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.phase += dt * 0.8;
        f.x += Math.sin(f.phase) * f.drift * dt;
        if (f.y > h + 10 || f.x < -10 || f.x > w + 10) Object.assign(f, make(false), { x: Math.random() * w });
        ctx!.beginPath();
        ctx!.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(${f.color},${f.alpha})`;
        ctx!.shadowColor = 'rgba(120,90,160,0.25)';
        ctx!.shadowBlur = 3;
        ctx!.fill();
      }
      raf = requestAnimationFrame(frame);
    }

    function onVisibility() {
      cancelAnimationFrame(raf);
      if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }

    resize();
    last = performance.now();
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-20"
    />
  );
}
