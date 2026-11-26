import { addDays, daysBetween, isIsoDate } from './dates';
import type { DateSource, ExpiryDate } from './types';

// Which source may replace which (Nr. 5, 12):
// - a label always replaces an estimate,
// - a date entered by hand is never overwritten by an estimate,
// - an explicit change by the user (manual or label) always wins.
const PRIORITY: Record<DateSource, number> = { estimate: 0, label: 1, manual: 1 };

/** Returns the date to keep when `incoming` arrives for a product that has `current`. */
export const applyExpiry = (current: ExpiryDate | null, incoming: ExpiryDate): ExpiryDate => {
  if (current === null) return incoming;
  return PRIORITY[incoming.source] >= PRIORITY[current.source] ? incoming : current;
};

export type LabelDateCheck = 'ok' | 'invalid' | 'inPast' | 'tooFarAhead';

// ASSUMPTION: the roadmap says "höchstens 3 Jahre in der Zukunft"; 3 years = 3 × 365 + 1 days.
const MAX_DAYS_AHEAD = 3 * 365 + 1;

/** Plausibility of a date read from a label (Phase 3): not in the past, at most 3 years ahead. */
export const checkLabelDate = (date: string, todayIso: string): LabelDateCheck => {
  if (!isIsoDate(date)) return 'invalid';
  const days = daysBetween(todayIso, date);
  if (days < 0) return 'inPast';
  if (days > MAX_DAYS_AHEAD) return 'tooFarAhead';
  return 'ok';
};

export const latestPlausibleLabelDate = (todayIso: string): string => addDays(todayIso, MAX_DAYS_AHEAD);
