// Calendar dates as ISO strings ("2026-10-16"), always in the phone's local time zone.
// Arithmetic runs on UTC noon so daylight saving changes never shift a day.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

const toUtcNoon = (isoDate: string): number => {
  const match = ISO_DATE.exec(isoDate);
  if (!match) throw new Error(`invalid ISO date: ${isoDate}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
};

const fromUtc = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** Local calendar date of a moment, e.g. today. */
export const toIsoDate = (moment: Date): string =>
  `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;

export const today = (): string => toIsoDate(new Date());

export const isIsoDate = (value: string): boolean => {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  return fromUtc(toUtcNoon(value)) === value;
};

export const addDays = (isoDate: string, days: number): string => fromUtc(toUtcNoon(isoDate) + days * DAY_MS);

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export const daysBetween = (from: string, to: string): number =>
  Math.round((toUtcNoon(to) - toUtcNoon(from)) / DAY_MS);

/** Parses Swiss input like "16.10.2026" or "16.10.26"; returns null if it is not a real date. */
export const parseSwissDate = (input: string): string | null => {
  const match = /^\s*(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\s*$/.exec(input);
  if (!match) return null;
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  const iso = `${year}-${pad(Number(match[2]))}-${pad(Number(match[1]))}`;
  return isIsoDate(iso) ? iso : null;
};

export const formatSwissDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
};

/** Day of week, 0 = Sunday … 6 = Saturday. */
export const weekday = (isoDate: string): number => new Date(toUtcNoon(isoDate)).getUTCDay();

/** Parses "18:00" into hours and minutes; null if invalid. */
export const parseTime = (value: string): { hours: number; minutes: number } | null => {
  const match = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
};

export const formatTime = (time: { hours: number; minutes: number }): string =>
  `${pad(time.hours)}:${pad(time.minutes)}`;
