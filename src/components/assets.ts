// Figma assets (SVG), loaded with expo-image. Line icons are tinted with `tintColor`.

import type { Category } from '@/domain';

import { ICON_SOURCES } from './Icon';

/** Line icon per category (Figma «Icon/…»). */
export const CATEGORY_ICONS: Record<Category, number> = {
  readyMeals: ICON_SOURCES.pot,
  other: ICON_SOURCES.dots,
  dairy: ICON_SOURCES.milk,
  meat: ICON_SOURCES.meat,
  fish: ICON_SOURCES.fish,
  vegetables: ICON_SOURCES.carrot,
  fruit: ICON_SOURCES.apple,
  sauces: ICON_SOURCES.jar,
  drinks: ICON_SOURCES.bottle,
};

/** Coloured compartment illustrations of the fridge (Figma «Illustration/…»). */
export const FRIDGE_ILLUSTRATIONS: Record<Category, { source: number; width: number; height: number }> = {
  readyMeals: { source: require('../../assets/fridge/illustration-ready-meals.svg'), width: 44, height: 34 },
  other: { source: require('../../assets/fridge/illustration-other.svg'), width: 30, height: 26 },
  dairy: { source: require('../../assets/fridge/illustration-dairy.svg'), width: 84, height: 64 },
  meat: { source: require('../../assets/fridge/illustration-meat.svg'), width: 32, height: 32 },
  fish: { source: require('../../assets/fridge/illustration-fish.svg'), width: 44, height: 24 },
  vegetables: { source: require('../../assets/fridge/illustration-vegetables.svg'), width: 44, height: 40 },
  fruit: { source: require('../../assets/fridge/illustration-fruit.svg'), width: 44, height: 40 },
  sauces: { source: require('../../assets/fridge/illustration-sauces.svg'), width: 54, height: 50 },
  drinks: { source: require('../../assets/fridge/illustration-drinks.svg'), width: 54, height: 60 },
};

/** Small product illustrations from «04 · Prüfen» (sizes as in Figma). */
export const PRODUCT_ILLUSTRATIONS = {
  mincedMeat: { source: require('../../assets/illustrations/minced-meat.svg'), width: 26, height: 16.7 },
  yoghurt: { source: require('../../assets/illustrations/yoghurt.svg'), width: 23.8, height: 26 },
  milk: { source: require('../../assets/illustrations/milk.svg'), width: 16, height: 28 },
  carrots: { source: require('../../assets/illustrations/carrots.svg'), width: 22, height: 29 },
  apple: { source: require('../../assets/illustrations/apple.svg'), width: 22.9, height: 26.1 },
  chicken: { source: require('../../assets/illustrations/chicken.svg'), width: 25.6, height: 26 },
  spinach: { source: require('../../assets/illustrations/spinach.svg'), width: 27, height: 21.5 },
  toast: { source: require('../../assets/illustrations/toast.svg'), width: 26, height: 24.9 },
  pasta: { source: require('../../assets/illustrations/spaghetti.svg'), width: 16, height: 27 },
  eaten: { source: require('../../assets/illustrations/eaten.svg'), width: 32, height: 32 },
  discarded: { source: require('../../assets/illustrations/discarded.svg'), width: 32, height: 32 },
  givenAway: { source: require('../../assets/illustrations/given-away.svg'), width: 32, height: 32 },
  /** Recipe teaser on Home (Figma «Illustration/topf», 36 × 28). */
  pot: { source: require('../../assets/illustrations/pot.svg'), width: 36, height: 28 },
} as const;

export const ICONS = {
  alert: ICON_SOURCES.alert,
  calendar: ICON_SOURCES.cal,
  check: ICON_SOURCES.check,
  clock: ICON_SOURCES.clock,
  info: ICON_SOURCES.info,
  leaf: ICON_SOURCES.leaf,
  mic: ICON_SOURCES.mic,
  minus: ICON_SOURCES.minus,
  plus: ICON_SOURCES.plus,
  receipt: ICON_SOURCES.receipt,
  scan: ICON_SOURCES.scan,
  search: ICON_SOURCES.search,
  send: ICON_SOURCES.send,
} as const;

export const MASCOT = {
  /** Frugi as an ink sketch (47 × 83 incl. the sprout), default mood. */
  frugi: require('../../assets/mascot/frugi.svg'),
  /** Frugi with his brush (76 × 83), the painter on Willkommen and empty states. */
  brush: require('../../assets/mascot/frugi-brush.svg'),
  /** Waiting / listening. */
  wait: require('../../assets/mascot/frugi-wait.svg'),
  /** Something went wrong (AI unreachable). */
  error: require('../../assets/mascot/frugi-error.svg'),
  /** «Frugio hört zu» (kept name for the voice screen). */
  listening: require('../../assets/mascot/frugi-wait.svg'),
  /** Chat avatar. */
  avatar: require('../../assets/mascot/frugi.svg'),
} as const;

/** Aspect ratio (width / height) of the Frugi sketches. */
export const MASCOT_RATIO = { frugi: 47 / 83, brush: 76 / 83, wait: 47 / 83, error: 47 / 83 } as const;

export type PaintedFood = Category | 'butter' | 'milk' | 'yoghurt' | 'poultry' | 'greens';

// Painted food (oil-paint strokes, made for Frugio; see ROADMAP «Entscheide»).
// object: the food alone · small: with a small shadow dab · large: on its painted ground (Home shelf).
export const PAINTED: Record<PaintedFood, { object: number; small: number; large: number }> = {
  readyMeals: {
    object: require('../../assets/paint/food/readyMeals-object.png'),
    small: require('../../assets/paint/food/readyMeals-small.png'),
    large: require('../../assets/paint/food/readyMeals.png'),
  },
  other: {
    object: require('../../assets/paint/food/other-object.png'),
    small: require('../../assets/paint/food/other-small.png'),
    large: require('../../assets/paint/food/other.png'),
  },
  dairy: {
    object: require('../../assets/paint/food/dairy-object.png'),
    small: require('../../assets/paint/food/dairy-small.png'),
    large: require('../../assets/paint/food/dairy.png'),
  },
  meat: {
    object: require('../../assets/paint/food/meat-object.png'),
    small: require('../../assets/paint/food/meat-small.png'),
    large: require('../../assets/paint/food/meat.png'),
  },
  fish: {
    object: require('../../assets/paint/food/fish-object.png'),
    small: require('../../assets/paint/food/fish-small.png'),
    large: require('../../assets/paint/food/fish.png'),
  },
  vegetables: {
    object: require('../../assets/paint/food/vegetables-object.png'),
    small: require('../../assets/paint/food/vegetables-small.png'),
    large: require('../../assets/paint/food/vegetables.png'),
  },
  fruit: {
    object: require('../../assets/paint/food/fruit-object.png'),
    small: require('../../assets/paint/food/fruit-small.png'),
    large: require('../../assets/paint/food/fruit.png'),
  },
  sauces: {
    object: require('../../assets/paint/food/sauces-object.png'),
    small: require('../../assets/paint/food/sauces-small.png'),
    large: require('../../assets/paint/food/sauces.png'),
  },
  drinks: {
    object: require('../../assets/paint/food/drinks-object.png'),
    small: require('../../assets/paint/food/drinks-small.png'),
    large: require('../../assets/paint/food/drinks.png'),
  },
  milk: {
    object: require('../../assets/paint/food/milk-object.png'),
    small: require('../../assets/paint/food/milk-small.png'),
    large: require('../../assets/paint/food/milk.png'),
  },
  yoghurt: {
    object: require('../../assets/paint/food/yoghurt-object.png'),
    small: require('../../assets/paint/food/yoghurt-small.png'),
    large: require('../../assets/paint/food/yoghurt.png'),
  },
  poultry: {
    object: require('../../assets/paint/food/poultry-object.png'),
    small: require('../../assets/paint/food/poultry-small.png'),
    large: require('../../assets/paint/food/poultry.png'),
  },
  greens: {
    object: require('../../assets/paint/food/greens-object.png'),
    small: require('../../assets/paint/food/greens-small.png'),
    large: require('../../assets/paint/food/greens.png'),
  },
  butter: {
    object: require('../../assets/paint/food/butter-object.png'),
    small: require('../../assets/paint/food/butter-small.png'),
    large: require('../../assets/paint/food/butter.png'),
  },
};

/** Which painting shows a product: the category, with butter, milk, yoghurt, poultry and leafy greens as their own pictures (the dairy
 * painting is a cheese wedge, which is wrong for these). */
export function paintedFood(product: { name: string; category: Category }): PaintedFood {
  const name = product.name.toLowerCase();
  const has = (...words: string[]) => words.some((w) => name.includes(w));
  if (product.category === 'dairy') {
    if (has('butter', 'anke')) return 'butter';
    if (has('joghurt', 'jogurt', 'yoghurt', 'yogurt', 'quark', 'skyr')) return 'yoghurt';
    if (has('milch', 'milk', 'drink')) return 'milk';
  }
  // ASSUMPTION: poultry and leafy greens are recognised by common German and English words in the name.
  if (
    product.category === 'meat' &&
    has('poulet', 'huhn', 'hühn', 'hähnchen', 'chicken', 'geflügel', 'truthahn', 'trute', 'ente', 'turkey')
  )
    return 'poultry';
  if (
    product.category === 'vegetables' &&
    has(
      'spinat',
      'salat',
      'rucola',
      'mangold',
      'nüssler',
      'lattich',
      'kohlblätter',
      'grünkohl',
      'kale',
      'spinach',
      'lettuce',
      'basilikum',
      'kräuter',
    )
  )
    return 'greens';
  return product.category;
}

/** Painted UI pieces: brush ends of the freshness bars, the cream button swipe, the fridge light. */
export const PAINT_UI = {
  barLeft: require('../../assets/paint/ui/bar-l.png'),
  barMiddle: require('../../assets/paint/ui/bar-m.png'),
  barRight: require('../../assets/paint/ui/bar-r.png'),
  barTexture: require('../../assets/paint/ui/bar-tex.png'),
  buttonCream: require('../../assets/paint/ui/btn-cream2.png'),
  underline: require('../../assets/paint/ui/under-cream.png'),
  fridgeGlow: require('../../assets/paint/ui/fx-glow.png'),
  tagToday: require('../../assets/paint/ui/tag-today.png'),
  tagSoon: require('../../assets/paint/ui/tag-soon.png'),
  stillLife: require('../../assets/paint/ui/login.png'),
  stillLifeGround: require('../../assets/paint/ui/ground.png'),
} as const;
