import { inStock, dueSoon, USE_SOON_DAYS } from './inventory';
import type { Product, Recipe } from './types';

/** Input for suggestRecipes (Phase 6): items due within 3 days first, then the rest of the inventory. */
export const recipeInput = (products: readonly Product[], todayIso: string): { soon: Product[]; others: Product[] } => {
  const soon = dueSoon(products, todayIso, USE_SOON_DAYS);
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

/** Recipe photos from Figma (`assets/recipes/`). */
export type RecipePhoto = 'chickenPan' | 'lentilSoup';

const SOUP_WORDS = /suppe|eintopf|linsen|curry|dal\b|bouillon/i;
const PAN_WORDS = /poulet|huhn|hähnchen|geflügel|pfanne|geschnetzeltes|spinat/i;

/**
 * Picks the Figma photo that fits a recipe, or null (the app then shows the pot illustration).
 * ASSUMPTION: Figma has only two recipe photos, so a photo is used only where it matches the dish:
 * soups and stews get the lentil soup, poultry and pan dishes get the chicken-spinach pan.
 * Without a matching word, the category of the first used product decides (meat → pan).
 */
export const recipePhoto = (
  recipe: Pick<Recipe, 'title' | 'productIds'>,
  products: readonly Product[],
): RecipePhoto | null => {
  if (SOUP_WORDS.test(recipe.title)) return 'lentilSoup';
  if (PAN_WORDS.test(recipe.title)) return 'chickenPan';
  const main = products.find((p) => p.id === recipe.productIds[0]);
  return main?.category === 'meat' ? 'chickenPan' : null;
};
