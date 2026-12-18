// Freshness level shown as a painted bar (redesign style tile «Pegel»): fixed steps instead of a
// continuous percentage, so bars can be compared at a glance and two items with the same urgency look
// the same. Expired items count as «heute» (the bar never disappears; the text says «abgelaufen»).

export type FreshnessStep = 'today' | 'tomorrow' | 'days2to3' | 'days4to7' | 'fresh';

export const freshnessStep = (daysLeft: number): FreshnessStep => {
  if (daysLeft <= 0) return 'today';
  if (daysLeft === 1) return 'tomorrow';
  if (daysLeft <= 3) return 'days2to3';
  if (daysLeft <= 7) return 'days4to7';
  return 'fresh';
};

/** Length of the bar as a share of the full track. */
export const FRESHNESS_LENGTH: Record<FreshnessStep, number> = {
  today: 0.15,
  tomorrow: 0.3,
  days2to3: 0.5,
  days4to7: 0.75,
  fresh: 1,
};
