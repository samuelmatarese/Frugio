// Settings for testing the prototype, stored on the phone. Shown in the menu.

import { readJson, writeJson } from '@/data/storage';

export type SpeechVariant = 'device' | 'apertus';

export interface DevSettings {
  /** Mock AI throws «KI nicht erreichbar», to test the fallback paths. */
  simulateAiOffline: boolean;
  /** Phase 5: B = speech recognition of the phone (de-CH), A = audio to Apertus. */
  speechVariant: SpeechVariant;
}

const KEY = 'frugio.devSettings';
const DEFAULTS: DevSettings = { simulateAiOffline: false, speechVariant: 'device' };

let cache: DevSettings | null = null;

export async function getDevSettings(): Promise<DevSettings> {
  if (!cache) cache = { ...DEFAULTS, ...(await readJson<Partial<DevSettings>>(KEY, {})) };
  return cache;
}

export async function updateDevSettings(patch: Partial<DevSettings>): Promise<DevSettings> {
  cache = { ...(await getDevSettings()), ...patch };
  await writeJson(KEY, cache);
  return cache;
}
