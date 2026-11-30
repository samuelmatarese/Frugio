import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getBackend, type NewProduct, type ProductPatch } from '@/data';
import type { CaptureMethod, Product, Recipe, Retailer, User } from '@/domain';
import { cancelReminders, rescheduleReminders } from '@/services/notifications';

interface AppState {
  /** undefined while the session is being restored. */
  user: User | null | undefined;
  products: Product[];
  productsLoaded: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(input: { name: string; email: string; password: string }): Promise<void>;
  signOut(): Promise<void>;
  updateUser(patch: Partial<Pick<User, 'name' | 'reminderTime'>>): Promise<void>;
  reload(): Promise<void>;
  savePurchase(input: {
    date: string;
    captureMethod: CaptureMethod;
    retailer?: Retailer;
    products: NewProduct[];
  }): Promise<void>;
  updateProduct(id: string, patch: ProductPatch): Promise<Product>;
  /** Recalculates the daily reminder, e.g. after the permission was granted. */
  refreshReminders(): Promise<void>;
  /** Last recipe suggestions (Phase 6), kept while the app runs. */
  recipes: Recipe[] | null;
  setRecipes(recipes: Recipe[] | null): void;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const backend = getBackend();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);

  useEffect(() => {
    backend.auth
      .getCurrentUser()
      .then(setUser)
      .catch(() => setUser(null));
  }, [backend]);

  const reload = useCallback(async () => {
    if (!user) return;
    setProducts(await backend.inventory.listProducts());
    setProductsLoaded(true);
  }, [backend, user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    backend.inventory
      .listProducts()
      .then((list) => {
        if (cancelled) return;
        setProducts(list);
        setProductsLoaded(true);
      })
      .catch((error) => console.warn('loading products failed', error));
    return () => {
      cancelled = true;
    };
  }, [backend, user]);

  // Phase 4: recompute reminders on start and after every inventory change.
  useEffect(() => {
    if (user && productsLoaded) rescheduleReminders(products, user.reminderTime);
  }, [user, products, productsLoaded]);

  const value = useMemo<AppState>(
    () => ({
      user,
      products,
      productsLoaded,
      recipes,
      setRecipes,
      async signIn(email, password) {
        const next = await backend.auth.signIn(email, password);
        setProducts([]);
        setProductsLoaded(false);
        setUser(next);
      },
      async signUp(input) {
        const next = await backend.auth.signUp(input);
        setProducts([]);
        setProductsLoaded(false);
        setUser(next);
      },
      async signOut() {
        await backend.auth.signOut();
        await cancelReminders();
        setRecipes(null);
        setProducts([]);
        setProductsLoaded(false);
        setUser(null);
      },
      async updateUser(patch) {
        setUser(await backend.auth.updateUser(patch));
      },
      reload,
      async savePurchase(input) {
        const { products: created } = await backend.inventory.savePurchase(input);
        setProducts((current) => [...current, ...created]);
        setRecipes(null);
      },
      async updateProduct(id, patch) {
        const updated = await backend.inventory.updateProduct(id, patch);
        setProducts((current) => current.map((p) => (p.id === id ? updated : p)));
        if (patch.status) setRecipes(null);
        return updated;
      },
      async refreshReminders() {
        if (user) await rescheduleReminders(products, user.reminderTime);
      },
    }),
    [backend, user, products, productsLoaded, recipes, reload],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
