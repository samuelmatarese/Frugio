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

/**
 * Sections of the review screen as in Figma «04 · Prüfen» (Nr. 10, 11). Critical items always come first:
 * - scan: critical, estimated «zu verbrauchen bis» (fresh meat, fish …): an estimate is too unsafe,
 * - check: other critical items with an estimated date (e.g. yoghurt, UHT milk),
 * - recognized: everything else; critical items with a known date (label, by hand) on top.
 */
export interface ReviewSections {
  scan: ReviewItem[];
  check: ReviewItem[];
  recognized: ReviewItem[];
}

export const reviewSections = (items: readonly ReviewItem[]): ReviewSections => {
  const scan: ReviewItem[] = [];
  const check: ReviewItem[] = [];
  const recognizedCritical: ReviewItem[] = [];
  const recognizedOther: ReviewItem[] = [];
  for (const item of items) {
    const critical = isCritical(item.product);
    const estimated = item.expiry.source === 'estimate';
    if (critical && estimated && item.expiry.type === 'useBy') scan.push(item);
    else if (critical && estimated) check.push(item);
    else if (critical) recognizedCritical.push(item);
    else recognizedOther.push(item);
  }
  const sorted = (list: ReviewItem[]) => sortByExpiry(list.map(withName)).map(unwrap);
  return {
    scan: sorted(scan),
    check: sorted(check),
    recognized: [...sorted(recognizedCritical), ...sorted(recognizedOther)],
  };
};

/**
 * Critical items whose date is still an estimate (Nr. 11). The purchase can only be saved once this is empty:
 * every critical item needs a date from the package, scanned (`label`) or typed in (`manual`).
 */
// ASSUMPTION: typing the date in by hand counts as checked, so the purchase can still be saved when scanning
// fails (no readable label, AI not reachable).
export const uncheckedCriticalItems = (items: readonly ReviewItem[]): ReviewItem[] =>
  items.filter((item) => isCritical(item.product) && item.expiry.source === 'estimate');

const withName = (item: ReviewItem) => ({ item, name: item.product.name, expiry: item.expiry });
const unwrap = ({ item }: { item: ReviewItem }) => item;

/** Name without amounts and packaging («Rahmjoghurt Nature 180 g» → «rahmjoghurt nature»). */
export const normalizeProductName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/\b\d+([.,]\d+)?\s*(g|kg|l|dl|cl|ml|stk|stück|x)\b\.?/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Name without amounts, for running text («Rindshackfleisch 500 g» → «Rindshackfleisch»). */
export const shortProductName = (name: string): string =>
  name
    .replace(/,?\s*\b\d+([.,]\d+)?\s*(g|kg|l|dl|cl|ml|stk|stück|x)\b\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || name;

/**
 * Same product already in stock? (Figma «Du hast noch einen, haltbar bis …»).
 * ASSUMPTION: same category and one normalised name contains the other (at least 4 letters).
 * Returns the item that expires first.
 */
export const findInStock = (
  product: Pick<RecognizedProduct, 'name' | 'category'>,
  inventory: readonly Product[],
): Product | null => {
  const name = normalizeProductName(product.name);
  if (name.length < 4) return null;
  const matches = inStock(inventory).filter((p) => {
    if (p.category !== product.category) return false;
    const other = normalizeProductName(p.name);
    return other.length >= 4 && (other.includes(name) || name.includes(other));
  });
  return sortByExpiry(matches)[0] ?? null;
};
