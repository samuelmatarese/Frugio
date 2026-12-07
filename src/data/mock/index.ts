// Mock backend: accounts and inventory are stored on the phone (AsyncStorage).
// Each account only sees its own products, like Row Level Security later in Supabase.
// Passwords are stored in plain text on the phone: acceptable for a mock, never for Supabase.

import { addDays, today, type Product, type Purchase, type User } from '@/domain';

import { createId, readJson, removeKey, writeJson } from '../storage';
import { AuthError, type AuthService, type Backend, type InventoryRepository, type NewProduct } from '../types';

interface StoredAccount {
  user: User;
  password: string;
}

const KEY_ACCOUNTS = 'frugio.mock.accounts';
const KEY_SESSION = 'frugio.mock.session';
const keyProducts = (userId: string) => `frugio.mock.products.${userId}`;
const keyPurchases = (userId: string) => `frugio.mock.purchases.${userId}`;

// ASSUMPTION: Supabase Auth requires at least 6 characters by default; the mock uses the same rule.
const MIN_PASSWORD_LENGTH = 6;
const DEFAULT_REMINDER_TIME = '18:00';

export const DEMO_EMAIL = 'demo@frugio.ch';
export const DEMO_PASSWORD = 'frugio123';
/** First name that works for any gender. */
export const DEMO_NAME = 'Robin';

// ASSUMPTION: a short delay makes loading states visible, like a real backend.
const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

async function loadAccounts(): Promise<StoredAccount[]> {
  const accounts = await readJson<StoredAccount[]>(KEY_ACCOUNTS, []);
  // Earlier versions called the demo user «Demo»; rename it on phones that still have that account.
  const legacy = accounts.find((a) => a.user.email === DEMO_EMAIL && a.user.name === 'Demo');
  if (legacy) {
    legacy.user = { ...legacy.user, name: DEMO_NAME };
    await writeJson(KEY_ACCOUNTS, accounts);
  }
  if (!accounts.some((a) => a.user.email === DEMO_EMAIL)) {
    const demo: StoredAccount = {
      user: { id: createId(), name: DEMO_NAME, email: DEMO_EMAIL, reminderTime: DEFAULT_REMINDER_TIME },
      password: DEMO_PASSWORD,
    };
    accounts.push(demo);
    await writeJson(KEY_ACCOUNTS, accounts);
    await writeJson(keyProducts(demo.user.id), demoProducts(demo.user.id));
  }
  return accounts;
}

/** Demo inventory relative to today, based on the Figma example. */
export function demoProducts(userId: string): Product[] {
  const t = today();
  const p = (
    name: string,
    category: Product['category'],
    storageLocation: Product['storageLocation'],
    days: number,
    type: Product['expiry']['type'],
    source: Product['expiry']['source'] = 'estimate',
    quantity = 1,
  ): Product => ({
    id: createId(),
    userId,
    purchaseId: null,
    name,
    quantity,
    category,
    storageLocation,
    status: 'inStock',
    expiry: { date: addDays(t, days), type, source },
  });
  return [
    p('Pouletbrust', 'meat', 'fridge', 0, 'useBy', 'manual', 2),
    p('Vollmilch 1 l', 'dairy', 'fridge', 2, 'useBy', 'manual'),
    p('Blattspinat 200 g', 'vegetables', 'fridge', 1, 'bestBefore'),
    p('Toastbrot', 'other', 'pantry', 2, 'bestBefore'),
    p('Rahmjoghurt Nature', 'dairy', 'fridge', 5, 'bestBefore', 'estimate', 2),
    p('Eier', 'dairy', 'fridge', 14, 'bestBefore', 'manual', 6),
    p('Gruyère 250 g', 'dairy', 'fridge', 20, 'bestBefore', 'manual'),
    p('Rüebli 1 kg', 'vegetables', 'fridge', 8, 'bestBefore'),
    p('Gala-Äpfel', 'fruit', 'pantry', 6, 'bestBefore', 'estimate', 4),
    p('Spaghetti 500 g', 'other', 'pantry', 300, 'bestBefore', 'manual'),
    p('Erbsen 500 g', 'vegetables', 'freezer', 200, 'bestBefore', 'manual'),
    p('Lachsfilet', 'fish', 'freezer', 60, 'bestBefore', 'estimate'),
    p('Ketchup', 'sauces', 'fridge', 60, 'bestBefore', 'manual'),
    p('Pesto alla Genovese', 'sauces', 'fridge', 4, 'bestBefore', 'estimate'),
    p('Mineralwasser 1.5 l', 'drinks', 'fridge', 200, 'bestBefore', 'manual'),
    p('Orangensaft 1 l', 'drinks', 'fridge', 6, 'bestBefore', 'manual'),
  ];
}

function createMockAuth(): AuthService {
  return {
    async getCurrentUser() {
      const userId = await readJson<string | null>(KEY_SESSION, null);
      if (!userId) return null;
      const accounts = await loadAccounts();
      return accounts.find((a) => a.user.id === userId)?.user ?? null;
    },

    async signIn(email, password) {
      await delay();
      const accounts = await loadAccounts();
      const account = accounts.find((a) => a.user.email === normalizeEmail(email));
      if (!account || account.password !== password) throw new AuthError('invalidCredentials');
      await writeJson(KEY_SESSION, account.user.id);
      return account.user;
    },

    async signUp({ name, email, password }) {
      await delay();
      const normalized = normalizeEmail(email);
      if (!isEmail(normalized)) throw new AuthError('invalidEmail');
      if (password.length < MIN_PASSWORD_LENGTH) throw new AuthError('weakPassword');
      const accounts = await loadAccounts();
      if (accounts.some((a) => a.user.email === normalized)) throw new AuthError('emailTaken');
      const user: User = {
        id: createId(),
        name: name.trim() || normalized.split('@')[0],
        email: normalized,
        reminderTime: DEFAULT_REMINDER_TIME,
      };
      await writeJson(KEY_ACCOUNTS, [...accounts, { user, password }]);
      await writeJson(KEY_SESSION, user.id);
      return user;
    },

    async signOut() {
      await removeKey(KEY_SESSION);
    },

    async updateUser(patch) {
      const userId = await readJson<string | null>(KEY_SESSION, null);
      const accounts = await loadAccounts();
      const account = accounts.find((a) => a.user.id === userId);
      if (!account) throw new AuthError('unavailable');
      account.user = { ...account.user, ...patch };
      await writeJson(KEY_ACCOUNTS, accounts);
      return account.user;
    },
  };
}

function createMockInventory(auth: AuthService): InventoryRepository {
  const requireUser = async () => {
    const user = await auth.getCurrentUser();
    if (!user) throw new AuthError('unavailable');
    return user;
  };

  return {
    async listProducts() {
      const user = await requireUser();
      const products = await readJson<Product[]>(keyProducts(user.id), []);
      return products.filter((p) => p.userId === user.id);
    },

    async savePurchase({ date, captureMethod, retailer, products }) {
      await delay();
      const user = await requireUser();
      const purchase: Purchase = {
        id: createId(),
        userId: user.id,
        date,
        captureMethod,
        status: 'saved',
        ...(retailer ? { retailer } : {}),
      };
      const created = products.map(
        (p: NewProduct): Product => ({
          ...p,
          id: createId(),
          userId: user.id,
          purchaseId: purchase.id,
          status: 'inStock',
        }),
      );
      const purchases = await readJson<Purchase[]>(keyPurchases(user.id), []);
      const existing = await readJson<Product[]>(keyProducts(user.id), []);
      await writeJson(keyPurchases(user.id), [...purchases, purchase]);
      await writeJson(keyProducts(user.id), [...existing, ...created]);
      return { purchase, products: created };
    },

    async updateProduct(id, patch) {
      const user = await requireUser();
      const products = await readJson<Product[]>(keyProducts(user.id), []);
      const index = products.findIndex((p) => p.id === id && p.userId === user.id);
      if (index < 0) throw new Error(`product ${id} not found`);
      products[index] = { ...products[index], ...patch };
      await writeJson(keyProducts(user.id), products);
      return products[index];
    },
  };
}

export function createMockBackend(): Backend {
  const auth = createMockAuth();
  return { kind: 'mock', auth, inventory: createMockInventory(auth) };
}
