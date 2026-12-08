import AsyncStorage from '@react-native-async-storage/async-storage';

import { EMBEDDED } from '@/embed';

// Small JSON wrapper around AsyncStorage for the mock backend and local settings.
// Embedded in the presentation, everything stays in memory: each copy of the app starts from fresh demo data and
// two copies (presentation and speaker notes) never write into each other's storage.
const memory = new Map<string, string>();
const store = EMBEDDED
  ? {
      getItem: async (key: string) => memory.get(key) ?? null,
      setItem: async (key: string, value: string) => void memory.set(key, value),
      removeItem: async (key: string) => void memory.delete(key),
    }
  : AsyncStorage;

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await store.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  await store.setItem(key, JSON.stringify(value));
}

export async function removeKey(key: string): Promise<void> {
  await store.removeItem(key);
}

/** Random id in UUID v4 format (good enough for the mock; Supabase creates its own ids). */
export const createId = (): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
