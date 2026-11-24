// Domain model, see glossary and "Fachmodell" in CLAUDE.md.

export type StorageLocation = 'fridge' | 'freezer' | 'pantry';
export type Category = 'meat' | 'fish' | 'dairy' | 'readyMeals' | 'vegetables' | 'fruit' | 'other';
export type ProductStatus = 'inStock' | 'eaten' | 'discarded';
export type DateSource = 'estimate' | 'label' | 'manual';
export type DateType = 'useBy' | 'bestBefore';
export type PurchaseStatus = 'inReview' | 'saved';
export type CaptureMethod = 'photo' | 'voice' | 'manual';
export type Retailer = 'coop' | 'migros' | 'denner' | 'other';

export const CATEGORIES: readonly Category[] = [
  'meat',
  'fish',
  'dairy',
  'readyMeals',
  'vegetables',
  'fruit',
  'other',
];

export interface User {
  id: string;
  name: string;
  email: string;
  /** Local time of the daily reminder, e.g. "18:00". */
  reminderTime: string;
}

export interface ExpiryDate {
  /** ISO date, e.g. "2026-10-16". */
  date: string;
  type: DateType;
  source: DateSource;
}

export interface Product {
  id: string;
  userId: string;
  purchaseId: string | null;
  name: string;
  quantity: number;
  category: Category;
  storageLocation: StorageLocation;
  status: ProductStatus;
  expiry: ExpiryDate;
}

export interface Purchase {
  id: string;
  userId: string;
  date: string;
  captureMethod: CaptureMethod;
  status: PurchaseStatus;
  retailer?: Retailer;
}

export interface Recipe {
  title: string;
  durationMinutes: number;
  instructions: string;
  productIds: string[];
}

export type RecognizedProduct = Pick<Product, 'name' | 'quantity' | 'category' | 'storageLocation'>;
