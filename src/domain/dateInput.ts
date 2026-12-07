// Date entered by keyboard or voice (Nr. 11): replaces the former label scanner.
// Understands what people type or say in Standard and Swiss German:
// «16.10.2026», «16.10.», «16 10 26», «16. Oktober», «bis morgen», «übermorn», «Friitig», «in 3 Tagen».

import { addDays, isIsoDate, weekday } from './dates';
import type { DateType } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

const MONTHS: Record<string, number> = {
  januar: 1, jan: 1, jänner: 1,
  februar: 2, feb: 2, hornig: 2,
  märz: 3, maerz: 3, mär: 3, mrz: 3,
  april: 4, apr: 4, aprill: 4,
  mai: 5, mei: 5,
  juni: 6, jun: 6,
  juli: 7, jul: 7,
  august: 8, aug: 8, ougscht: 8,
  september: 9, sept: 9, sep: 9,
  oktober: 10, okt: 10,
  november: 11, nov: 11,
  dezember: 12, dez: 12,
};

const WEEKDAYS: Record<string, number> = {
  sonntag: 0, sunntig: 0,
  montag: 1, mäntig: 1, montig: 1,
  dienstag: 2, zischtig: 2,
  mittwoch: 3, mittwuch: 3,
  donnerstag: 4, donnschtig: 4,
  freitag: 5, friitig: 5, fritig: 5,
  samstag: 6, samschtig: 6,
};

const NUMBERS: Record<string, number> = {
  ein: 1, eine: 1, einem: 1, einer: 1, eis: 1, ere: 1,
  zwei: 2, zwöi: 2, zwo: 2, zwee: 2,
  drei: 3, drü: 3,
  vier: 4, vieri: 4,
  fünf: 5, füf: 5, foif: 5,
  sechs: 6, sächs: 6,
  sieben: 7, sibe: 7,
  acht: 8,
  neun: 9, nüün: 9,
  zehn: 10, zäh: 10,
};

export interface EnteredDate {
  date: string;
  /** Only set if the words name the date type («zu verbrauchen bis», «mindestens haltbar bis»). */
  type?: DateType;
}

const toIso = (year: number, month: number, day: number): string | null => {
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  return isIsoDate(iso) ? iso : null;
};

/** Day and month without a year: this year, or next year if that day is already over. */
const withoutYear = (month: number, day: number, todayIso: string): string | null => {
  const year = Number(todayIso.slice(0, 4));
  const iso = toIso(year, month, day);
  if (iso && iso >= todayIso) return iso;
  return toIso(year + 1, month, day);
};

const fullYear = (text: string) => (text.length === 2 ? 2000 + Number(text) : Number(text));

const amount = (word: string): number | null =>
  /^\d+$/.test(word) ? Number(word) : word in NUMBERS ? NUMBERS[word] : null;

/**
 * Turns a typed or spoken date into an ISO date; null if it cannot be understood.
 * ASSUMPTION: ordinal number words («sechzehnter Oktober») are not needed, the phone's speech
 * recognition writes days as digits.
 */
export function parseEnteredDate(input: string, todayIso: string): EnteredDate | null {
  const text = input.toLowerCase().trim();
  if (!text) return null;
  const type: DateType | undefined = /verbrauch/.test(text)
    ? 'useBy'
    : /mindestens|mindestes/.test(text)
      ? 'bestBefore'
      : undefined;
  const result = (date: string | null): EnteredDate | null => (date ? (type ? { date, type } : { date }) : null);

  // Digits: «16.10.2026», «16.10.26», «16.10.», «16/10», «16 10 2026»
  const numeric = /(?:^|[^\d])(\d{1,2})\s*[./\s-]\s*(\d{1,2})(?:\s*[./\s-]\s*(\d{4}|\d{2}))?\.?(?:[^\d]|$)/.exec(text);
  if (numeric) {
    const [, d, m, y] = numeric;
    return result(y ? toIso(fullYear(y), Number(m), Number(d)) : withoutYear(Number(m), Number(d), todayIso));
  }

  const words = text
    .replace(/[^\p{L}\d\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  // Month names: «16. Oktober 2026», «16 okt»
  for (let i = 1; i < words.length; i += 1) {
    const month = MONTHS[words[i]];
    const day = /^\d{1,2}$/.test(words[i - 1]) ? Number(words[i - 1]) : null;
    if (month && day) {
      const year = words[i + 1] && /^(\d{4}|\d{2})$/.test(words[i + 1]) ? fullYear(words[i + 1]) : null;
      return result(year ? toIso(year, month, day) : withoutYear(month, day, todayIso));
    }
  }

  // Relative days
  if (words.includes('übermorgen') || words.includes('übermorn')) return result(addDays(todayIso, 2));
  if (words.includes('morgen') || words.includes('morn')) return result(addDays(todayIso, 1));
  if (words.includes('heute') || words.includes('hüt')) return result(todayIso);

  for (const word of words) {
    if (word in WEEKDAYS) {
      const diff = (WEEKDAYS[word] - weekday(todayIso) + 7) % 7 || 7;
      return result(addDays(todayIso, diff));
    }
  }

  // «in 3 Tagen», «in drü Täg», «in einer Woche», «in zwei Wochen»
  const inIndex = words.indexOf('in');
  if (inIndex >= 0 && inIndex + 2 < words.length) {
    const n = amount(words[inIndex + 1]);
    const unit = words[inIndex + 2];
    if (n !== null && /^(tag|tage|tagen|täg|tääg)$/.test(unit)) return result(addDays(todayIso, n));
    if (n !== null && /^(woche|wochen|wuche|wuchä)$/.test(unit)) return result(addDays(todayIso, 7 * n));
  }
  return null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Days of a month for a calendar grid that starts on Monday.
 * Empty cells (null) fill the first and last week.
 */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const days = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= days; d += 1) cells.push(`${year}-${pad2(month)}-${pad2(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** Year and month of an ISO date, for the calendar. */
export function monthOf(isoDate: string): { year: number; month: number } {
  return { year: Number(isoDate.slice(0, 4)), month: Number(isoDate.slice(5, 7)) };
}

/** Moves a {year, month} pair by delta months. */
export function shiftMonth(ym: { year: number; month: number }, delta: number): { year: number; month: number } {
  const index = ym.year * 12 + (ym.month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}
