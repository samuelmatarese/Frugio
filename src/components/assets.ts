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
  /** «Frugio hört zu» (80 × 100). */
  listening: require('../../assets/mascot/listening.svg'),
  /** Chat avatar (32.4 × 40.5). */
  avatar: require('../../assets/mascot/avatar.svg'),
} as const;
