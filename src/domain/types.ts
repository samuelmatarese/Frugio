// Domain model, see glossary and "Fachmodell" in CLAUDE.md.

export type StorageLocation = 'fridge' | 'freezer' | 'pantry';
export type Category =
  | 'meat'
  | 'fish'
  | 'dairy'
  | 'readyMeals'
  | 'vegetables'
  | 'fruit'
  | 'sauces'
  | 'drinks'
  | 'other';
export type ProductStatus = 'inStock' | 'eaten' | 'discarded' | 'givenAway';
/** Optional answer to «Warum?» when a product was thrown away (Figma «10 · Entfernen»). */
export type DiscardReason = 'expired' | 'spoiledEarly' | 'boughtTooMuch' | 'dislike';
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
  'sauces',
  'drinks',
  'other',
];

/** Order of the «Warum?» grid: the two «it went bad» reasons first, then the two others. */
export const DISCARD_REASONS: readonly DiscardReason[] = ['expired', 'spoiledEarly', 'boughtTooMuch', 'dislike'];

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
  /** Only for status 'discarded'; null or missing when no reason was given. */
  discardReason?: DiscardReason | null;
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
  /** One step per line. */
  instructions: string;
  /** Inventory products the recipe uses («in deiner Küche»). */
  productIds: string[];
  /** Ingredients not in the inventory («du brauchst»), Phase 6. */
  missingIngredients: string[];
}

export type RecognizedProduct = Pick<Product, 'name' | 'quantity' | 'category' | 'storageLocation'>;

/** Result of AiService.recognizeProducts. */
export interface RecognitionResult {
  imageType?: 'receipt' | 'groceries';
  retailer?: Retailer;
  products: RecognizedProduct[];
  /**
   * Dates said in a voice purchase («Milch, haltbar bis Freitag»), by index in `products`.
   * Taken over with source 'manual' (Phase 5).
   */
  statedExpiry?: { index: number; date: string; type: DateType }[];
  /** Non-food lines the AI left out on purpose, e.g. «Abwaschmittel», «Tragtasche» (Figma «04 · Prüfen»). */
  ignoredItems?: string[];
}
