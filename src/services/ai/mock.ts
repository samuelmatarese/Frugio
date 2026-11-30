// Mock AI: fixed, plausible answers with a delay, so every flow works without the CSCS key.
// «KI offline simulieren» in the menu makes every call fail like a real outage.

import {
  estimateExpiryFallback,
  recipeInput,
  shortProductName,
  today,
  type Category,
  type Product,
  type Recipe,
  type RecognitionResult,
} from '@/domain';

import { getDevSettings } from '../devSettings';
import { parsePurchaseText } from './mockParser';
import { AiError, type AiService } from './types';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function simulate(ms: number) {
  await wait(ms);
  if ((await getDevSettings()).simulateAiOffline) throw new AiError('unavailable');
}

// Example receipt from the Figma screen «04 · Prüfen».
const RECEIPT: RecognitionResult = {
  imageType: 'receipt',
  retailer: 'other',
  ignoredItems: ['Abwaschmittel', 'Tragtasche'],
  products: [
    { name: 'Rindshackfleisch 500 g', quantity: 1, category: 'meat', storageLocation: 'fridge' },
    { name: 'Rahmjoghurt Nature', quantity: 2, category: 'dairy', storageLocation: 'fridge' },
    { name: 'Vollmilch UHT 1 l', quantity: 1, category: 'dairy', storageLocation: 'pantry' },
    { name: 'Rüebli 1 kg', quantity: 1, category: 'vegetables', storageLocation: 'fridge' },
    { name: 'Gala-Äpfel', quantity: 4, category: 'fruit', storageLocation: 'pantry' },
    { name: 'Spaghetti 500 g', quantity: 1, category: 'other', storageLocation: 'pantry' },
  ],
};

const RECIPE_TEMPLATES: Record<Category, { title: (name: string) => string; minutes: number; missing: string[] }> = {
  meat: { title: (n) => `${n}-Pfanne mit Reis`, minutes: 25, missing: ['Zitrone'] },
  fish: { title: (n) => `${n} mit Ofengemüse`, minutes: 30, missing: ['Dill'] },
  dairy: { title: (n) => `Gratin mit ${n}`, minutes: 40, missing: ['Muskatnuss'] },
  readyMeals: { title: (n) => `${n} mit frischem Salat`, minutes: 20, missing: ['Salat'] },
  vegetables: { title: (n) => `${n}-Suppe`, minutes: 35, missing: ['Gemüsebouillon'] },
  fruit: { title: (n) => `${n}-Crumble`, minutes: 35, missing: ['Haferflocken'] },
  sauces: { title: (n) => `Pasta mit ${n}`, minutes: 15, missing: ['Teigwaren'] },
  drinks: { title: (n) => `Smoothie mit ${n}`, minutes: 10, missing: ['Banane'] },
  other: { title: (n) => `Resteteller mit ${n}`, minutes: 15, missing: ['Kräuter'] },
};

function mockRecipes(products: Product[]): Recipe[] {
  const { soon, others } = recipeInput(products, today());
  return soon.slice(0, 3).map((main, i): Recipe => {
    const template = RECIPE_TEMPLATES[main.category];
    const side = others[i] ?? soon.find((p) => p.id !== main.id);
    const ingredients = side ? [main, side] : [main];
    return {
      title: template.title(shortProductName(main.name)),
      durationMinutes: template.minutes,
      productIds: ingredients.map((p) => p.id),
      missingIngredients: template.missing,
      instructions: [
        `${ingredients.map((p) => shortProductName(p.name)).join(' und ')} vorbereiten und in mundgerechte Stücke schneiden.`,
        'In einer Pfanne mit wenig Öl anbraten, mit Salz und Pfeffer würzen.',
        `${template.missing.join(', ')} dazugeben und kurz ziehen lassen.`,
        'Sofort servieren.',
      ].join('\n'),
    };
  });
}

export function createMockAiService(): AiService {
  return {
    async status() {
      try {
        await simulate(300);
        return { ok: true, model: 'Mock', mock: true };
      } catch {
        return { ok: false, reason: 'unavailable' };
      }
    },

    async recognizeProducts(input) {
      if ('text' in input) {
        await simulate(800);
        return parsePurchaseText(input.text, today());
      }
      // ASSUMPTION: ~2.5 s is in the range of a real 8B answer for a short receipt.
      await simulate(2500);
      return JSON.parse(JSON.stringify(RECEIPT)) as RecognitionResult;
    },

    async estimateExpiry(products, purchaseDate) {
      await simulate(600);
      return products.map((p) => estimateExpiryFallback(p, purchaseDate));
    },

    async readLabel() {
      await simulate(1200);
      // Same date as printed on the example label (assets/demo/label.jpg), so demos look consistent.
      return { date: '2027-10-16', type: 'useBy' };
    },

    async suggestRecipes(products) {
      await simulate(1500);
      return mockRecipes(products);
    },

    async transcribe() {
      await simulate(1500);
      return 'Ich ha Milch, zwöi Öpfel und Hackfleisch bis morn kauft';
    },
  };
}
