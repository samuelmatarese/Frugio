// Figma assets (SVG), loaded with expo-image. Line icons are tinted with `tintColor`.

import type { Category } from '@/domain';

/** Line icon per category (Figma «icon/…», 20 px). */
export const CATEGORY_ICONS: Record<Category, number> = {
  readyMeals: require('../../assets/fridge/icon-pot.svg'),
  other: require('../../assets/fridge/icon-dots.svg'),
  dairy: require('../../assets/fridge/icon-milk.svg'),
  meat: require('../../assets/fridge/icon-meat.svg'),
  fish: require('../../assets/fridge/icon-fish.svg'),
  vegetables: require('../../assets/fridge/icon-carrot.svg'),
  fruit: require('../../assets/fridge/icon-apple.svg'),
  sauces: require('../../assets/fridge/icon-jar.svg'),
  drinks: require('../../assets/fridge/icon-bottle.svg'),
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
} as const;

export const ICONS = {
  alert: require('../../assets/icons/alert.svg'),
  calendar: require('../../assets/icons/calendar.svg'),
  check: require('../../assets/icons/check.svg'),
  clock: require('../../assets/fridge/icon-clock-amber.svg'),
  info: require('../../assets/fridge/icon-info.svg'),
  leaf: require('../../assets/icons/leaf.svg'),
  mic: require('../../assets/icons/mic.svg'),
  minus: require('../../assets/icons/minus.svg'),
  plus: require('../../assets/icons/plus.svg'),
  receipt: require('../../assets/icons/receipt.svg'),
  scan: require('../../assets/icons/scan.svg'),
  search: require('../../assets/fridge/icon-search.svg'),
  send: require('../../assets/icons/send.svg'),
} as const;

export const MASCOT = {
  /** «Frugio hört zu» (80 × 100). */
  listening: require('../../assets/mascot/listening.svg'),
  /** Chat avatar (32.4 × 40.5). */
  avatar: require('../../assets/mascot/avatar.svg'),
} as const;
