// App-side client for the «ai» edge function. The API key lives only in the edge function.

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// ASSUMPTION: 20 s is enough for a short status prompt; later actions get their own timeouts.
const STATUS_TIMEOUT_MS = 20_000;

export type AiStatus =
  | { ok: true; model: string }
  | { ok: false; reason: 'notConfigured' | 'unavailable' };

export const isSupabaseConfigured = (): boolean => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

async function callAi<T>(action: string, payload: object, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/ai`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        apikey: SUPABASE_ANON_KEY ?? '',
      },
      body: JSON.stringify({ action, ...payload }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`ai function returned ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** Never throws: the prototype must keep working when the AI is down. */
export async function getAiStatus(): Promise<AiStatus> {
  if (!isSupabaseConfigured()) {
    return { ok: false, reason: 'notConfigured' };
  }
  try {
    const result = await callAi<{ ok: boolean; model?: string }>('status', {}, STATUS_TIMEOUT_MS);
    return result.ok && result.model ? { ok: true, model: result.model } : { ok: false, reason: 'unavailable' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
