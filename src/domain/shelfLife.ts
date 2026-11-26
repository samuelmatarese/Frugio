import { addDays } from './dates';
import type { Category, DateType, ExpiryDate, RecognizedProduct, StorageLocation } from './types';

interface ShelfLife {
  days: number;
  type: DateType;
}

// Fallback without AI (Phase 3): typical shelf life after purchase, per category and storage location.
// ASSUMPTION: rough values for unopened products from Swiss retail practice; not validated by a food expert.
// Critical categories (meat, fish, dairy, ready meals) use «zu verbrauchen bis» in the fridge.
export const SHELF_LIFE: Record<Category, Record<StorageLocation, ShelfLife>> = {
  meat: {
    fridge: { days: 2, type: 'useBy' }, // ASSUMPTION
    freezer: { days: 90, type: 'bestBefore' }, // ASSUMPTION
    pantry: { days: 180, type: 'bestBefore' }, // ASSUMPTION: cured or canned meat
  },
  fish: {
    fridge: { days: 2, type: 'useBy' }, // ASSUMPTION
    freezer: { days: 90, type: 'bestBefore' }, // ASSUMPTION
    pantry: { days: 365, type: 'bestBefore' }, // ASSUMPTION: canned fish
  },
  dairy: {
    fridge: { days: 7, type: 'useBy' }, // ASSUMPTION
    freezer: { days: 60, type: 'bestBefore' }, // ASSUMPTION
    pantry: { days: 90, type: 'bestBefore' }, // ASSUMPTION: UHT milk
  },
  readyMeals: {
    fridge: { days: 3, type: 'useBy' }, // ASSUMPTION
    freezer: { days: 90, type: 'bestBefore' }, // ASSUMPTION
    pantry: { days: 365, type: 'bestBefore' }, // ASSUMPTION: canned meals
  },
  vegetables: {
    fridge: { days: 7, type: 'bestBefore' }, // ASSUMPTION
    freezer: { days: 240, type: 'bestBefore' }, // ASSUMPTION
    pantry: { days: 14, type: 'bestBefore' }, // ASSUMPTION: potatoes, onions
  },
  fruit: {
    fridge: { days: 10, type: 'bestBefore' }, // ASSUMPTION
    freezer: { days: 240, type: 'bestBefore' }, // ASSUMPTION
    pantry: { days: 5, type: 'bestBefore' }, // ASSUMPTION
  },
  other: {
    fridge: { days: 14, type: 'bestBefore' }, // ASSUMPTION: sauces, opened jars
    freezer: { days: 180, type: 'bestBefore' }, // ASSUMPTION
    pantry: { days: 180, type: 'bestBefore' }, // ASSUMPTION: pasta, rice, canned goods
  },
};

/** Estimated expiry without AI; always marked as estimate. */
export const estimateExpiryFallback = (
  product: Pick<RecognizedProduct, 'category' | 'storageLocation'>,
  purchaseDate: string,
): ExpiryDate => {
  const life = SHELF_LIFE[product.category][product.storageLocation];
  return { date: addDays(purchaseDate, life.days), type: life.type, source: 'estimate' };
};

/** Default storage location for a category, used when nothing else is known. */
export const defaultStorageLocation = (category: Category): StorageLocation => {
  switch (category) {
    case 'meat':
    case 'fish':
    case 'dairy':
    case 'readyMeals':
    case 'vegetables':
      return 'fridge';
    default:
      return 'pantry';
  }
};
