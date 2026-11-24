import type { Category, Product } from './types';

/**
 * Critical items (Nr. 11) are determined by a fixed rule from the category, never by the AI.
 */
export const CRITICAL_CATEGORIES: readonly Category[] = ['meat', 'fish', 'dairy', 'readyMeals'];

export const isCritical = (product: Pick<Product, 'category'>): boolean =>
  CRITICAL_CATEGORIES.includes(product.category);
