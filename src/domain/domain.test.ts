import { suggestCategory } from './categorySuggestion';
import { addDays, daysBetween, formatSwissDate, isIsoDate, parseSwissDate, parseTime } from './dates';
import { monthGrid, monthOf, parseEnteredDate, shiftMonth } from './dateInput';
import { applyExpiry, checkEnteredDate } from './expiry';
import {
  byStorageLocation,
  compartmentAlert,
  dueSoon,
  findInStock,
  normalizeProductName,
  reviewSections,
  uncheckedCriticalItems,
  shortProductName,
  urgency,
  type ReviewItem,
} from './inventory';
import { keepRecipesUsingSoon, recipePhoto } from './recipes';
import { planReminders, selectDueProducts } from './reminders';
import { estimateExpiryFallback, SHELF_LIFE } from './shelfLife';
import { CATEGORIES, type Category, type ExpiryDate, type Product, type Recipe } from './types';

const TODAY = '2026-10-13';

let nextId = 0;
const product = (overrides: Partial<Product> & { daysLeft?: number } = {}): Product => {
  const { daysLeft = 5, ...rest } = overrides;
  nextId += 1;
  return {
    id: `p${nextId}`,
    userId: 'u1',
    purchaseId: null,
    name: `Produkt ${nextId}`,
    quantity: 1,
    category: 'other',
    storageLocation: 'fridge',
    status: 'inStock',
    expiry: { date: addDays(TODAY, daysLeft), type: 'bestBefore', source: 'manual' },
    ...rest,
  };
};

describe('dates', () => {
  it('adds days across month, year and DST changes', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });

  it('parses and formats Swiss dates', () => {
    expect(parseSwissDate('16.10.2026')).toBe('2026-10-16');
    expect(parseSwissDate('1.2.27')).toBe('2027-02-01');
    expect(parseSwissDate('31.02.2026')).toBeNull();
    expect(parseSwissDate('morgen')).toBeNull();
    expect(formatSwissDate('2026-10-16')).toBe('16.10.2026');
    expect(isIsoDate('2026-02-29')).toBe(false);
  });

  it('parses reminder times', () => {
    expect(parseTime('18:00')).toEqual({ hours: 18, minutes: 0 });
    expect(parseTime('7:05')).toEqual({ hours: 7, minutes: 5 });
    expect(parseTime('24:00')).toBeNull();
  });
});

describe('estimateExpiryFallback', () => {
  it('has a value for every category and storage location', () => {
    for (const category of CATEGORIES) {
      for (const location of ['fridge', 'freezer', 'pantry'] as const) {
        expect(SHELF_LIFE[category][location].days).toBeGreaterThan(0);
      }
    }
  });

  it('marks the result as estimate', () => {
    const expiry = estimateExpiryFallback({ category: 'meat', storageLocation: 'fridge' }, TODAY);
    expect(expiry).toEqual({ date: '2026-10-15', type: 'useBy', source: 'estimate' });
  });
});

describe('applyExpiry', () => {
  const estimate: ExpiryDate = { date: '2026-10-20', type: 'bestBefore', source: 'estimate' };
  const label: ExpiryDate = { date: '2026-10-16', type: 'useBy', source: 'label' };
  const manual: ExpiryDate = { date: '2026-10-18', type: 'useBy', source: 'manual' };

  it('lets a label replace an estimate', () => {
    expect(applyExpiry(estimate, label)).toEqual(label);
  });

  it('never overwrites a date changed by hand with an estimate', () => {
    expect(applyExpiry(manual, estimate)).toEqual(manual);
  });

  it('never overwrites a label date with an estimate', () => {
    expect(applyExpiry(label, estimate)).toEqual(label);
  });

  it('lets the user change a date by hand, also one read by the former label scanner', () => {
    expect(applyExpiry(label, manual)).toEqual(manual);
    expect(applyExpiry(manual, label)).toEqual(label);
  });
});

describe('checkEnteredDate', () => {
  it('accepts dates from today up to 3 years ahead', () => {
    expect(checkEnteredDate(TODAY, TODAY)).toBe('ok');
    expect(checkEnteredDate('2029-10-13', TODAY)).toBe('ok');
  });

  it('rejects past, far future and invalid dates', () => {
    expect(checkEnteredDate('2026-10-12', TODAY)).toBe('inPast');
    expect(checkEnteredDate('2029-10-15', TODAY)).toBe('tooFarAhead');
    expect(checkEnteredDate('2026-13-01', TODAY)).toBe('invalid');
  });
});

describe('parseEnteredDate', () => {
  // TODAY = Tuesday, 2026-10-13
  it('reads typed dates with and without year', () => {
    expect(parseEnteredDate('16.10.2026', TODAY)).toEqual({ date: '2026-10-16' });
    expect(parseEnteredDate('16.10.26', TODAY)).toEqual({ date: '2026-10-16' });
    expect(parseEnteredDate('16.10.', TODAY)).toEqual({ date: '2026-10-16' });
    expect(parseEnteredDate('16 10 2026', TODAY)).toEqual({ date: '2026-10-16' });
    expect(parseEnteredDate('5.1.', TODAY)).toEqual({ date: '2027-01-05' });
  });

  it('reads spoken dates in Standard and Swiss German', () => {
    expect(parseEnteredDate('16. Oktober', TODAY)).toEqual({ date: '2026-10-16' });
    expect(parseEnteredDate('bis 2. Jan 2027', TODAY)).toEqual({ date: '2027-01-02' });
    expect(parseEnteredDate('morgen', TODAY)).toEqual({ date: '2026-10-14' });
    expect(parseEnteredDate('bis übermorn', TODAY)).toEqual({ date: '2026-10-15' });
    expect(parseEnteredDate('bis Friitig', TODAY)).toEqual({ date: '2026-10-16' });
    expect(parseEnteredDate('Dienstag', TODAY)).toEqual({ date: '2026-10-20' });
    expect(parseEnteredDate('in drü Täg', TODAY)).toEqual({ date: '2026-10-16' });
    expect(parseEnteredDate('in zwei Wochen', TODAY)).toEqual({ date: '2026-10-27' });
  });

  it('picks up the date type only when it is said', () => {
    expect(parseEnteredDate('zu verbrauchen bis 16.10.', TODAY)).toEqual({ date: '2026-10-16', type: 'useBy' });
    expect(parseEnteredDate('mindestens haltbar bis 16. Oktober', TODAY)).toEqual({
      date: '2026-10-16',
      type: 'bestBefore',
    });
  });

  it('returns null for text without a real date', () => {
    expect(parseEnteredDate('', TODAY)).toBeNull();
    expect(parseEnteredDate('irgendwann', TODAY)).toBeNull();
    expect(parseEnteredDate('31.02.2026', TODAY)).toBeNull();
  });
});

describe('inventory', () => {
  it('lists items due within 3 days, sorted by date, without eaten items', () => {
    const later = product({ daysLeft: 2, name: 'B' });
    const soon = product({ daysLeft: 0, name: 'A' });
    const overdue = product({ daysLeft: -1, name: 'C' });
    const eaten = product({ daysLeft: 1, status: 'eaten' });
    const notYet = product({ daysLeft: 3 });
    expect(dueSoon([later, soon, overdue, eaten, notYet], TODAY).map((p) => p.id)).toEqual([
      overdue.id,
      soon.id,
      later.id,
    ]);
  });

  it('filters by storage location', () => {
    const fridge = product({ storageLocation: 'fridge' });
    const freezer = product({ storageLocation: 'freezer' });
    expect(byStorageLocation([fridge, freezer], 'freezer')).toEqual([freezer]);
  });

  it('computes urgency for the badge', () => {
    const at = (days: number, type: 'useBy' | 'bestBefore' = 'useBy'): ExpiryDate => ({
      date: addDays(TODAY, days),
      type,
      source: 'manual',
    });
    expect(urgency(at(-2), TODAY)).toEqual({ kind: 'expired', days: 2 });
    expect(urgency(at(0), TODAY)).toEqual({ kind: 'today' });
    expect(urgency(at(2), TODAY)).toEqual({ kind: 'soon', days: 2 });
    expect(urgency(at(1, 'bestBefore'), TODAY)).toEqual({ kind: 'check' });
    expect(urgency(at(5), TODAY)).toEqual({ kind: 'none' });
  });
});

describe('compartmentAlert', () => {
  it('counts items needing attention and reports the most urgent one', () => {
    const alert = compartmentAlert(
      [
        product({ daysLeft: 2 }),
        product({ daysLeft: 0 }),
        product({ daysLeft: 10 }),
        product({ daysLeft: 1, status: 'eaten' }),
      ],
      TODAY,
    );
    expect(alert).toEqual({ count: 2, mostUrgent: { kind: 'today' } });
  });

  it('prefers the nearest use-by date', () => {
    const useBy = (days: number) => ({
      daysLeft: days,
      expiry: { date: addDays(TODAY, days), type: 'useBy' as const, source: 'manual' as const },
    });
    const alert = compartmentAlert([product(useBy(2)), product(useBy(1))], TODAY);
    expect(alert).toEqual({ count: 2, mostUrgent: { kind: 'soon', days: 1 } });
  });

  it('returns null when nothing needs attention', () => {
    expect(compartmentAlert([product({ daysLeft: 9 })], TODAY)).toBeNull();
  });
});

describe('reviewSections', () => {
  const item = (
    key: string,
    category: Category,
    source: ExpiryDate['source'],
    type: ExpiryDate['type'] = 'bestBefore',
  ): ReviewItem => ({
    key,
    product: { name: key, quantity: 1, category, storageLocation: 'fridge' },
    expiry: { date: '2026-10-20', type, source },
  });

  it('puts critical items on top in purchase order, the rest by date', () => {
    const sections = reviewSections([
      { ...item('Rüebli', 'vegetables', 'estimate'), expiry: { date: '2026-10-25', type: 'bestBefore', source: 'estimate' } },
      item('Hackfleisch', 'meat', 'estimate', 'useBy'),
      item('Spaghetti', 'other', 'manual'),
      item('Joghurt', 'dairy', 'estimate'),
      item('Feta', 'dairy', 'label', 'useBy'),
    ]);
    expect(sections.critical.map((i) => i.key)).toEqual(['Hackfleisch', 'Joghurt', 'Feta']);
    expect(sections.other.map((i) => i.key)).toEqual(['Spaghetti', 'Rüebli']);
  });

  it('lists critical items that still have an estimated date', () => {
    const items = [
      item('Rüebli', 'vegetables', 'estimate'),
      item('Hackfleisch', 'meat', 'estimate', 'useBy'),
      item('Joghurt', 'dairy', 'estimate'),
      item('Feta', 'dairy', 'label', 'useBy'),
      item('Lachs', 'fish', 'manual', 'useBy'),
    ];
    expect(uncheckedCriticalItems(items).map((i) => i.key)).toEqual(['Hackfleisch', 'Joghurt']);
    expect(uncheckedCriticalItems(items.filter((i) => i.key !== 'Hackfleisch' && i.key !== 'Joghurt'))).toEqual([]);
  });
});

describe('findInStock', () => {
  it('finds the same product regardless of amounts', () => {
    const yoghurt = product({ name: 'Rahmjoghurt Nature', category: 'dairy', daysLeft: 5 });
    const older = product({ name: 'Rahmjoghurt Nature 180 g', category: 'dairy', daysLeft: 2 });
    const eaten = product({ name: 'Rahmjoghurt Nature', category: 'dairy', status: 'eaten' });
    expect(findInStock({ name: 'Rahmjoghurt Nature, 2 Stk.', category: 'dairy' }, [yoghurt, older, eaten])).toBe(older);
  });

  it('ignores other categories and very short names', () => {
    const milk = product({ name: 'Vollmilch 1 l', category: 'dairy' });
    expect(findInStock({ name: 'Vollmilch', category: 'drinks' }, [milk])).toBeNull();
    expect(findInStock({ name: 'Ei', category: 'dairy' }, [product({ name: 'Ei', category: 'dairy' })])).toBeNull();
  });

  it('shortens names for running text', () => {
    expect(shortProductName('Rindshackfleisch 500 g')).toBe('Rindshackfleisch');
    expect(shortProductName('Rahmjoghurt Nature, 2 Stk.')).toBe('Rahmjoghurt Nature');
    expect(shortProductName('500 g')).toBe('500 g');
  });

  it('normalises names', () => {
    expect(normalizeProductName('Rindshackfleisch 500 g')).toBe('rindshackfleisch');
    expect(normalizeProductName('Gala-Äpfel, 4 Stk.')).toBe('gala äpfel');
  });
});

describe('reminders', () => {
  it('selects products due within 2 days and flags critical ones from 1 day before', () => {
    const meatTomorrow = product({ category: 'meat', daysLeft: 1, name: 'Hackfleisch' });
    const meatIn2 = product({ category: 'meat', daysLeft: 2, name: 'Poulet' });
    const appleToday = product({ category: 'fruit', daysLeft: 0, name: 'Apfel' });
    const later = product({ daysLeft: 3 });
    const overdue = product({ daysLeft: -1 });
    const due = selectDueProducts([meatTomorrow, meatIn2, appleToday, later, overdue], TODAY);
    expect(due).toEqual([
      { productId: appleToday.id, name: 'Apfel', daysLeft: 0, checkDate: false },
      { productId: meatTomorrow.id, name: 'Hackfleisch', daysLeft: 1, checkDate: true },
      { productId: meatIn2.id, name: 'Poulet', daysLeft: 2, checkDate: false },
    ]);
  });

  it('plans no reminder on days without due products', () => {
    const now = new Date(2026, 9, 13, 10, 0);
    const tomorrow = product({ daysLeft: 1 });
    const plan = planReminders([tomorrow], now, '18:00');
    // Due 0–2 days before the date: today, tomorrow. Nothing after.
    expect(plan.map((r) => r.fireAt.getDate())).toEqual([13, 14]);
    expect(plan[0].fireAt.getHours()).toBe(18);
  });

  it('skips today once the reminder time has passed', () => {
    const now = new Date(2026, 9, 13, 19, 0);
    const plan = planReminders([product({ daysLeft: 1 })], now, '18:00');
    expect(plan.map((r) => r.fireAt.getDate())).toEqual([14]);
  });

  it('plans nothing for an empty inventory', () => {
    expect(planReminders([], new Date(2026, 9, 13, 10, 0), '18:00')).toEqual([]);
  });
});

describe('keepRecipesUsingSoon', () => {
  const recipe = (title: string, productIds: string[]): Recipe => ({
    title,
    durationMinutes: 20,
    instructions: '',
    productIds,
    missingIngredients: [],
  });

  it('keeps only recipes that use a product due within 3 days and drops unknown ids', () => {
    const soon = product({ daysLeft: 1 });
    const later = product({ daysLeft: 10 });
    const result = keepRecipesUsingSoon(
      [recipe('A', [soon.id, 'invented']), recipe('B', [later.id]), recipe('C', ['invented'])],
      [soon, later],
      TODAY,
    );
    expect(result).toEqual([recipe('A', [soon.id])]);
  });
});

describe('suggestCategory', () => {
  it.each([
    ['Feta 200 g', 'dairy'],
    ['Vollmilch UHT 1 l', 'dairy'],
    ['Eier, 6 Stk.', 'dairy'],
    ['Rindshackfleisch 500 g', 'meat'],
    ['Lachsfilet', 'fish'],
    ['Pizza Margherita', 'readyMeals'],
    ['Härdöpfel', 'vegetables'],
    ['Gala-Äpfel', 'fruit'],
    ['Pesto alla Genovese', 'sauces'],
    ['Orangensaft 1 l', 'drinks'],
    ['Spaghetti 500 g', 'other'],
  ] as const)('suggests a category for %s', (name, category) => {
    expect(suggestCategory(name)).toBe(category);
  });

  it('returns null for unknown names and does not match short stems inside words', () => {
    expect(suggestCategory('Xyz')).toBeNull();
    expect(suggestCategory('')).toBeNull();
    expect(suggestCategory('Weizen')).toBeNull();
  });
});

describe('recipePhoto', () => {
  const chicken = product({ id: 'c', category: 'meat', name: 'Rindshackfleisch' });
  const carrot = product({ id: 'v', category: 'vegetables', name: 'Rüebli' });

  it('uses the soup photo for soups and stews', () => {
    expect(recipePhoto({ title: 'Rüebli-Linsen-Suppe', productIds: ['v'] }, [carrot])).toBe('lentilSoup');
    expect(recipePhoto({ title: 'Gemüse-Curry', productIds: ['v'] }, [carrot])).toBe('lentilSoup');
  });

  it('uses the pan photo for poultry and pan dishes, or when meat is the main product', () => {
    expect(recipePhoto({ title: 'Pouletbrust-Pfanne mit Reis', productIds: [] }, [])).toBe('chickenPan');
    expect(recipePhoto({ title: 'Hackbraten', productIds: ['c'] }, [chicken])).toBe('chickenPan');
  });

  it('returns null when no photo fits', () => {
    expect(recipePhoto({ title: 'Rüebli-Crumble', productIds: ['v'] }, [carrot])).toBeNull();
  });
});

describe('monthGrid', () => {
  it('starts on Monday and fills whole weeks', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const cells = monthGrid(2026, 12);
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe('2026-12-01');
    expect(cells.filter(Boolean)).toHaveLength(31);
    expect(cells.length % 7).toBe(0);
  });

  it('handles leap years', () => {
    expect(monthGrid(2028, 2).filter(Boolean)).toHaveLength(29);
  });

  it('puts a month that starts on Sunday in the last column', () => {
    // November 2026 starts on a Sunday: six empty cells first.
    const cells = monthGrid(2026, 11);
    expect(cells.slice(0, 6).every((c) => c === null)).toBe(true);
    expect(cells[6]).toBe('2026-11-01');
    expect(cells).toHaveLength(42);
  });

  it('needs exactly four rows for a February that starts on Monday', () => {
    // February 2027 starts on a Monday and has 28 days.
    const cells = monthGrid(2027, 2);
    expect(cells[0]).toBe('2027-02-01');
    expect(cells).toHaveLength(28);
    expect(cells.every((c) => c !== null)).toBe(true);
  });
});

describe('shiftMonth', () => {
  it('crosses year boundaries', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
  });

  it('moves more than a year at once', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 25)).toEqual({ year: 2029, month: 1 });
    expect(shiftMonth({ year: 2026, month: 12 }, -25)).toEqual({ year: 2024, month: 11 });
  });
});

describe('monthOf', () => {
  it('reads year and month from an ISO date', () => {
    expect(monthOf('2026-03-09')).toEqual({ year: 2026, month: 3 });
  });
});
