// Real client: calls the Supabase edge function «ai», which holds the API key.
// The edge function validates the AI answer; this client checks the shape again
// so a broken answer never crashes the app.

import type { DateType, ExpiryDate, Recipe, RecognitionResult } from '@/domain';

import { AiError, type AiService } from './types';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// ASSUMPTION: timeouts per action; recognizeProducts must stay under 30 s overall (Nr. 16).
const TIMEOUT_MS = {
  status: 20_000,
  recognizeProducts: 25_000,
  estimateExpiry: 20_000,
  readLabel: 20_000,
  suggestRecipes: 40_000,
  transcribe: 30_000,
} as const;

type Action = keyof typeof TIMEOUT_MS;

export const isSupabaseConfigured = (): boolean => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/**
 * @param getAccessToken returns the login JWT once Supabase Auth is connected; until then the anon key is sent.
 */
export function createHttpAiService(getAccessToken: () => Promise<string | null> = async () => null): AiService {
  async function call<T>(action: Action, payload: object = {}): Promise<T> {
    if (!isSupabaseConfigured()) throw new AiError('notConfigured');
    const token = (await getAccessToken()) ?? SUPABASE_ANON_KEY;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS[action]);
    let response: Response;
    try {
      response = await fetch(`${SUPABASE_URL}/functions/v1/ai`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY ?? '',
        },
        body: JSON.stringify({ action, ...payload }),
        signal: controller.signal,
      });
    } catch {
      throw new AiError('unavailable');
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 422) throw new AiError('invalidResponse');
    if (!response.ok) throw new AiError('unavailable');
    try {
      return (await response.json()) as T;
    } catch {
      throw new AiError('invalidResponse');
    }
  }

  const ensure = <T>(value: T | undefined | null, check: (v: T) => boolean): T => {
    if (value === undefined || value === null || !check(value)) throw new AiError('invalidResponse');
    return value;
  };

  return {
    async status() {
      try {
        const result = await call<{ ok: boolean; model?: string }>('status');
        return result.ok && result.model
          ? { ok: true, model: result.model, mock: false }
          : { ok: false, reason: 'unavailable' };
      } catch (error) {
        return { ok: false, reason: error instanceof AiError ? error.code : 'unavailable' };
      }
    },

    async recognizeProducts(input) {
      const result = await call<RecognitionResult>('recognizeProducts', input);
      ensure(result, (r) => Array.isArray(r.products));
      return result;
    },

    async estimateExpiry(products, purchaseDate) {
      const result = await call<{ dates: { date: string; type: DateType }[] }>('estimateExpiry', {
        products,
        purchaseDate,
      });
      const dates = ensure(result.dates, (d) => Array.isArray(d) && d.length === products.length);
      return dates.map((d): ExpiryDate => ({ date: d.date, type: d.type, source: 'estimate' }));
    },

    async readLabel(imageBase64) {
      const result = await call<{ label: { date: string; type: DateType } | null }>('readLabel', { imageBase64 });
      return result.label ?? null;
    },

    async suggestRecipes(products) {
      const result = await call<{ recipes: Recipe[] }>('suggestRecipes', {
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          quantity: p.quantity,
          category: p.category,
          expiry: p.expiry,
        })),
      });
      return ensure(result.recipes, (r) => Array.isArray(r));
    },

    async transcribe(audioBase64, format) {
      const result = await call<{ text: string }>('transcribe', { audioBase64, format });
      return ensure(result.text, (t) => typeof t === 'string');
    },
  };
}
