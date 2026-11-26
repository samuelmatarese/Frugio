// Turns an AI recognition result into review items with dates (Phase 2, 3, 5).

import { createId } from '@/data/storage';
import { estimateExpiryFallback, type ExpiryDate, type RecognitionResult, type RecognizedProduct, type ReviewItem } from '@/domain';

import { getAi } from './ai';

/**
 * Estimated dates come from the AI; if it fails, from the fixed table in src/domain/shelfLife.ts.
 * A date said by the user (voice) is taken over with source 'manual'.
 */
export async function buildReviewItems(result: RecognitionResult, purchaseDate: string): Promise<ReviewItem[]> {
  const products = result.products;
  let estimates: ExpiryDate[];
  try {
    estimates = products.length > 0 ? await getAi().estimateExpiry(products, purchaseDate) : [];
  } catch {
    estimates = products.map((p) => estimateExpiryFallback(p, purchaseDate));
  }
  return products.map((product, index) => {
    const stated = result.statedExpiry?.find((s) => s.index === index);
    const expiry: ExpiryDate = stated
      ? { date: stated.date, type: stated.type, source: 'manual' }
      : (estimates[index] ?? estimateExpiryFallback(product, purchaseDate));
    return { key: createId(), product, expiry };
  });
}

export const newReviewItem = (product: RecognizedProduct, expiry: ExpiryDate): ReviewItem => ({
  key: createId(),
  product,
  expiry,
});
