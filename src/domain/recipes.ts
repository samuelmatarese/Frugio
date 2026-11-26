import { inStock, useSoon, USE_SOON_DAYS } from './inventory';
import type { Product, Recipe } from './types';

/** Input for suggestRecipes (Phase 6): items due within 3 days first, then the rest of the inventory. */
export const recipeInput = (products: readonly Product[], todayIso: string): { soon: Product[]; others: Product[] } => {
  const soon = useSoon(products, todayIso, USE_SOON_DAYS);
  const soonIds = new Set(soon.map((p) => p.id));
  return { soon, others: inStock(products).filter((p) => !soonIds.has(p.id)) };
};

/**
 * Keeps only recipes that use at least one product due within 3 days (Phase 6 acceptance),
 * and drops product ids that are not in the inventory (the AI may invent some).
 */
export const keepRecipesUsingSoon = (
  recipes: readonly Recipe[],
  products: readonly Product[],
  todayIso: string,
): Recipe[] => {
  const { soon, others } = recipeInput(products, todayIso);
  const soonIds = new Set(soon.map((p) => p.id));
  const knownIds = new Set([...soonIds, ...others.map((p) => p.id)]);
  return recipes
    .map((r) => ({ ...r, productIds: r.productIds.filter((id) => knownIds.has(id)) }))
    .filter((r) => r.productIds.some((id) => soonIds.has(id)));
};
