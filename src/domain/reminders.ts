import { isCritical } from './critical';
import { addDays, parseTime } from './dates';
import { daysLeft, inStock, sortByExpiry } from './inventory';
import type { Product } from './types';

// Daily reminder (Phase 4, Nr. 6, 11).
// ASSUMPTION: «Produkte der nächsten 2 Tage» = due today, tomorrow or the day after (0–2 days left).
// Overdue items are not repeated every day.
export const REMINDER_DAYS = 2;
// ASSUMPTION: «heikle Produkte ab 1 Tag vorher mit „Datum prüfen“» = critical items with
// at most 1 day left get the extra hint to check the date on the package.
export const CRITICAL_CHECK_DAYS = 1;

export interface DueItem {
  productId: string;
  name: string;
  daysLeft: number;
  checkDate: boolean;
}

/** Products to mention in the reminder on `dayIso`. Empty list = no reminder that day. */
export const selectDueProducts = (products: readonly Product[], dayIso: string): DueItem[] =>
  sortByExpiry(inStock(products))
    .map((p) => ({ p, days: daysLeft(p.expiry, dayIso) }))
    .filter(({ days }) => days >= 0 && days <= REMINDER_DAYS)
    .map(({ p, days }) => ({
      productId: p.id,
      name: p.name,
      daysLeft: days,
      checkDate: isCritical(p) && days <= CRITICAL_CHECK_DAYS,
    }));

export interface PlannedReminder {
  /** Local moment the notification fires. */
  fireAt: Date;
  items: DueItem[];
}

// ASSUMPTION: plan one week ahead; the plan is recomputed on every app start and inventory change.
export const PLAN_DAYS = 7;

/**
 * Reminders for the coming days, computed from the current inventory.
 * Days without due products get no reminder. Today is skipped if the time has passed.
 */
export const planReminders = (
  products: readonly Product[],
  now: Date,
  reminderTime: string,
  days = PLAN_DAYS,
): PlannedReminder[] => {
  const time = parseTime(reminderTime) ?? { hours: 18, minutes: 0 };
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const plan: PlannedReminder[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = addDays(todayIso, offset);
    const [y, m, d] = day.split('-').map(Number);
    const fireAt = new Date(y, m - 1, d, time.hours, time.minutes, 0, 0);
    if (fireAt.getTime() <= now.getTime()) continue;
    const items = selectDueProducts(products, day);
    if (items.length > 0) plan.push({ fireAt, items });
  }
  return plan;
};
