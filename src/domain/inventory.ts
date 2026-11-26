import { isCritical } from './critical';
import { daysBetween } from './dates';
import type { Category, ExpiryDate, Product, RecognizedProduct, StorageLocation } from './types';

/** «Bald verbrauchen» on Home: next 3 days (Phase 1), overdue items included. */
export const USE_SOON_DAYS = 3;

export const inStock = (products: readonly Product[]): Product[] =>
  products.filter((p) => p.status === 'inStock');

export const sortByExpiry = <T extends { expiry: ExpiryDate; name: string }>(items: readonly T[]): T[] =>
  [...items].sort((a, b) => a.expiry.date.localeCompare(b.expiry.date) || a.name.localeCompare(b.name, 'de-CH'));

export const daysLeft = (expiry: ExpiryDate, todayIso: string): number => daysBetween(todayIso, expiry.date);

export const dueSoon = (products: readonly Product[], todayIso: string, days = USE_SOON_DAYS): Product[] =>
  sortByExpiry(inStock(products).filter((p) => daysLeft(p.expiry, todayIso) < days));

export const byStorageLocation = (products: readonly Product[], location: StorageLocation): Product[] =>
  sortByExpiry(inStock(products).filter((p) => p.storageLocation === location));

export const countByCategory = (products: readonly Product[]): Record<Category, number> => {
  const counts: Record<Category, number> = {
    meat: 0,
    fish: 0,
    dairy: 0,
    readyMeals: 0,
    vegetables: 0,
    fruit: 0,
    sauces: 0,
    drinks: 0,
    other: 0,
  };
  for (const p of products) counts[p.category] += 1;
  return counts;
};

/**
 * How urgent an item is, for the coloured badge:
 * - expired / today: «Heute» or «Abgelaufen»,
 * - «zu verbrauchen bis» within the use-soon window: «Morgen» / «In N Tagen»,
 * - «mindestens haltbar bis» within the window: «Bald prüfen» (still edible after the date).
 */
export type Urgency =
  | { kind: 'expired'; days: number }
  | { kind: 'today' }
  | { kind: 'soon'; days: number }
  | { kind: 'check' }
  | { kind: 'none' };

export const urgency = (expiry: ExpiryDate, todayIso: string): Urgency => {
  const days = daysLeft(expiry, todayIso);
  if (days < 0) return { kind: 'expired', days: -days };
  if (days === 0) return { kind: 'today' };
  if (days >= USE_SOON_DAYS) return { kind: 'none' };
  return expiry.type === 'useBy' ? { kind: 'soon', days } : { kind: 'check' };
};

/**
 * Status pill of a compartment in the fridge view (Figma «1 heute», «1 in 2 Tagen», «1 bald»):
 * how many items need attention, and the most urgent state among them. null = nothing to show.
 */
export interface CompartmentAlert {
  count: number;
  mostUrgent: Exclude<Urgency, { kind: 'none' }>;
}

const URGENCY_RANK = { expired: 0, today: 1, soon: 2, check: 3 } as const;

export const compartmentAlert = (products: readonly Product[], todayIso: string): CompartmentAlert | null => {
  let mostUrgent: CompartmentAlert['mostUrgent'] | null = null;
  let count = 0;
  for (const p of inStock(products)) {
    const u = urgency(p.expiry, todayIso);
    if (u.kind === 'none') continue;
    count += 1;
    const better =
      mostUrgent === null ||
      URGENCY_RANK[u.kind] < URGENCY_RANK[mostUrgent.kind] ||
      (u.kind === 'soon' && mostUrgent.kind === 'soon' && u.days < mostUrgent.days);
    if (better) mostUrgent = u;
  }
  return mostUrgent ? { count, mostUrgent } : null;
};

/** One line in the review screen (Nr. 10) before it is saved. */
export interface ReviewItem {
  key: string;
  product: RecognizedProduct;
  expiry: ExpiryDate;
}

export interface ReviewSections {
  /** Critical items (Nr. 11): always on top, user should check the date on the package. */
  critical: ReviewItem[];
  /** Non-critical items with an estimated date. */
  estimated: ReviewItem[];
  /** Non-critical items whose date comes from the label or was entered by hand. */
  confirmed: ReviewItem[];
}

export const reviewSections = (items: readonly ReviewItem[]): ReviewSections => {
  const sections: ReviewSections = { critical: [], estimated: [], confirmed: [] };
  for (const item of items) {
    if (isCritical(item.product)) sections.critical.push(item);
    else if (item.expiry.source === 'estimate') sections.estimated.push(item);
    else sections.confirmed.push(item);
  }
  return {
    critical: sortByExpiry(sections.critical.map(withName)).map(unwrap),
    estimated: sortByExpiry(sections.estimated.map(withName)).map(unwrap),
    confirmed: sortByExpiry(sections.confirmed.map(withName)).map(unwrap),
  };
};

const withName = (item: ReviewItem) => ({ item, name: item.product.name, expiry: item.expiry });
const unwrap = ({ item }: { item: ReviewItem }) => item;
