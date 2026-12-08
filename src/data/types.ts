// Backend interfaces. Screens only use these; the implementation is chosen in src/data/index.ts.
// Mock: src/data/mock/ (data on the phone). Supabase: to be added in src/data/supabase/
// (see docs/supabase-handover.md).

import type { CaptureMethod, Product, Purchase, Retailer, User } from '@/domain';

export type AuthErrorCode = 'invalidCredentials' | 'emailTaken' | 'invalidEmail' | 'weakPassword' | 'unavailable';

export class AuthError extends Error {
  constructor(public readonly code: AuthErrorCode) {
    super(code);
    this.name = 'AuthError';
  }
}

export interface AuthService {
  /** The logged-in user, or null. */
  getCurrentUser(): Promise<User | null>;
  signIn(email: string, password: string): Promise<User>;
  signUp(input: { name: string; email: string; password: string }): Promise<User>;
  signOut(): Promise<void>;
  updateUser(patch: Partial<Pick<User, 'name' | 'reminderTime'>>): Promise<User>;
}

/** A product before it is saved: no id, user, purchase or status yet. */
export type NewProduct = Pick<Product, 'name' | 'quantity' | 'category' | 'storageLocation' | 'expiry'>;

export type ProductPatch = Partial<Pick<Product, 'name' | 'quantity' | 'category' | 'storageLocation' | 'status' | 'expiry' | 'discardReason'>>;

/**
 * Every call only sees the data of the logged-in user
 * (mock: filtered by user id; Supabase: Row Level Security).
 */
export interface InventoryRepository {
  listProducts(): Promise<Product[]>;
  /** Saves a reviewed purchase (status 'saved') with its products (status 'inStock'). */
  savePurchase(input: {
    date: string;
    captureMethod: CaptureMethod;
    retailer?: Retailer;
    products: NewProduct[];
  }): Promise<{ purchase: Purchase; products: Product[] }>;
  updateProduct(id: string, patch: ProductPatch): Promise<Product>;
}

export interface Backend {
  kind: 'mock' | 'supabase';
  auth: AuthService;
  inventory: InventoryRepository;
}
