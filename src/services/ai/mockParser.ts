// Mock only: turns a spoken or typed purchase into products with a small word list,
// so the voice flow can be demonstrated without the AI. The real recognition is done by Apertus.

import {
  addDays,
  isCritical,
  parseSwissDate,
  weekday,
  type Category,
  type DateType,
  type RecognitionResult,
  type StorageLocation,
} from '@/domain';

interface Entry {
  words: string[];
  name: string;
  category: Category;
  storageLocation: StorageLocation;
}

const ENTRIES: Entry[] = [
  { words: ['milch'], name: 'Milch', category: 'dairy', storageLocation: 'fridge' },
  { words: ['joghurt', 'jogurt', 'jogurts', 'joghurts'], name: 'Joghurt', category: 'dairy', storageLocation: 'fridge' },
  { words: ['käse', 'chäs', 'gruyère', 'emmentaler'], name: 'Käse', category: 'dairy', storageLocation: 'fridge' },
  { words: ['eier', 'eili'], name: 'Eier', category: 'dairy', storageLocation: 'fridge' },
  { words: ['butter', 'anke'], name: 'Butter', category: 'dairy', storageLocation: 'fridge' },
  { words: ['rahm', 'sahne'], name: 'Rahm', category: 'dairy', storageLocation: 'fridge' },
  { words: ['hackfleisch', 'ghackets', 'ghacktes'], name: 'Hackfleisch', category: 'meat', storageLocation: 'fridge' },
  { words: ['poulet', 'pouletbrust', 'hähnchen', 'huhn'], name: 'Poulet', category: 'meat', storageLocation: 'fridge' },
  { words: ['wurst', 'würst', 'cervelat', 'schinken', 'speck'], name: 'Wurstwaren', category: 'meat', storageLocation: 'fridge' },
  { words: ['lachs', 'fisch', 'forelle'], name: 'Lachs', category: 'fish', storageLocation: 'fridge' },
  { words: ['pizza', 'lasagne', 'fertiggericht'], name: 'Pizza', category: 'readyMeals', storageLocation: 'freezer' },
  { words: ['öpfel', 'äpfel', 'apfel', 'öpfu'], name: 'Äpfel', category: 'fruit', storageLocation: 'pantry' },
  { words: ['banane', 'bananen'], name: 'Bananen', category: 'fruit', storageLocation: 'pantry' },
  { words: ['birne', 'birnen', 'bire'], name: 'Birnen', category: 'fruit', storageLocation: 'pantry' },
  { words: ['rüebli', 'karotten', 'karotte'], name: 'Rüebli', category: 'vegetables', storageLocation: 'fridge' },
  { words: ['tomate', 'tomaten', 'tomate'], name: 'Tomaten', category: 'vegetables', storageLocation: 'fridge' },
  { words: ['salat', 'nüsslisalat'], name: 'Salat', category: 'vegetables', storageLocation: 'fridge' },
  { words: ['spinat'], name: 'Spinat', category: 'vegetables', storageLocation: 'fridge' },
  { words: ['zwiebel', 'zwiebeln', 'zibele'], name: 'Zwiebeln', category: 'vegetables', storageLocation: 'pantry' },
  { words: ['kartoffeln', 'kartoffel', 'härdöpfel', 'herdöpfel'], name: 'Kartoffeln', category: 'vegetables', storageLocation: 'pantry' },
  { words: ['ketchup', 'senf', 'mayonnaise', 'mayo', 'pesto', 'sauce', 'sosse', 'dressing'], name: 'Sauce', category: 'sauces', storageLocation: 'fridge' },
  { words: ['wasser', 'mineral', 'mineralwasser', 'saft', 'orangensaft', 'bier', 'wein', 'cola', 'rivella', 'eistee'], name: 'Getränk', category: 'drinks', storageLocation: 'pantry' },
  { words: ['brot', 'brötli', 'zopf', 'toastbrot'], name: 'Brot', category: 'other', storageLocation: 'pantry' },
  { words: ['spaghetti', 'teigwaren', 'pasta', 'hörnli'], name: 'Teigwaren', category: 'other', storageLocation: 'pantry' },
  { words: ['reis'], name: 'Reis', category: 'other', storageLocation: 'pantry' },
];

const NUMBERS: Record<string, number> = {
  ein: 1, eine: 1, einen: 1, eis: 1, es: 1, en: 1, e: 1,
  zwei: 2, zwöi: 2, zwo: 2, zwee: 2,
  drei: 3, drü: 3,
  vier: 4, vieri: 4,
  fünf: 5, füf: 5, foif: 5,
  sechs: 6, sächs: 6,
  zehn: 10, zäh: 10,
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

const tokenize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\d.\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

function statedDate(tokens: string[], todayIso: string, category: Category): { date: string; type: DateType } | null {
  const bis = tokens.indexOf('bis');
  if (bis < 0 || bis + 1 >= tokens.length) return null;
  // Said type wins; otherwise critical items (fresh meat, fish, dairy, ready meals) get «zu verbrauchen bis».
  // ASSUMPTION: a bare «haltbar bis» is everyday speech and names no date type; only «mindestens» does.
  const type: DateType = tokens.some((t) => t.startsWith('verbrauch'))
    ? 'useBy'
    : tokens.includes('mindestens') || tokens.includes('mindestes')
      ? 'bestBefore'
      : isCritical({ category })
        ? 'useBy'
        : 'bestBefore';
  const word = tokens[bis + 1].replace(/\.$/, '');
  if (word === 'morgen' || word === 'morn') return { date: addDays(todayIso, 1), type };
  if (word === 'übermorgen' || word === 'übermorn') return { date: addDays(todayIso, 2), type };
  if (word in WEEKDAYS) {
    const diff = (WEEKDAYS[word] - weekday(todayIso) + 7) % 7 || 7;
    return { date: addDays(todayIso, diff), type };
  }
  const withYear = /^\d{1,2}\.\d{1,2}$/.test(word) ? `${word}.${todayIso.slice(0, 4)}` : word;
  const parsed = parseSwissDate(withYear);
  return parsed ? { date: parsed, type } : null;
}

export function parsePurchaseText(text: string, todayIso: string): RecognitionResult {
  const result: RecognitionResult = { products: [], statedExpiry: [] };
  const chunks = text.toLowerCase().split(/,|;|\bund\b|\bu\b|\bplus\b|\bsowie\b/);
  for (const chunk of chunks) {
    const tokens = tokenize(chunk);
    const entry = ENTRIES.find((e) => tokens.some((t) => e.words.includes(t)));
    if (!entry) {
      // «Milch gekauft, haltbar bis Freitag»: the date belongs to the previous product.
      const last = result.products.length - 1;
      const date = last >= 0 ? statedDate(tokens, todayIso, result.products[last].category) : null;
      if (date && last >= 0 && !result.statedExpiry?.some((s) => s.index === last)) {
        result.statedExpiry?.push({ index: last, ...date });
      }
      continue;
    }
    const entryIndex = tokens.findIndex((t) => entry.words.includes(t));
    let quantity = 1;
    for (const t of tokens.slice(0, entryIndex)) {
      if (/^\d+$/.test(t)) quantity = Number(t);
      else if (t in NUMBERS) quantity = NUMBERS[t];
    }
    // Sauces and drinks are broad groups: keep the word that was said («Orangensaft», «Ketchup»).
    const said = tokens[entryIndex];
    const name =
      entry.category === 'sauces' || entry.category === 'drinks' ? said.charAt(0).toUpperCase() + said.slice(1) : entry.name;
    result.products.push({
      name,
      quantity,
      category: entry.category,
      storageLocation: entry.storageLocation,
    });
    const date = statedDate(tokens, todayIso, entry.category);
    if (date) result.statedExpiry?.push({ index: result.products.length - 1, ...date });
  }
  return result;
}
