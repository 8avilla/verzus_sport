'use client';

import dynamic from 'next/dynamic';

// recharts (~300 KB) se descarga aparte, sin bloquear la hidratación del resto del dashboard.
const DashboardCharts = dynamic(() => import('./DashboardCharts'), {
  ssr: false,
  loading: () => <div className="h-64 rounded-xl bg-gray-100 animate-pulse" aria-hidden />,
});

export default DashboardCharts;
