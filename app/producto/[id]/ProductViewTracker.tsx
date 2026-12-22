'use client';

import { useEffect } from 'react';
import { trackEvent } from '@/lib/sessionId';

export default function ProductViewTracker({ productId, productName, category, price }: {
  productId: string;
  productName: string;
  category: string;
  price: number;
}) {
  useEffect(() => {
    trackEvent('product_view', { productId, productName, category, price });
  }, [productId, productName, category, price]);
  return null;
}
