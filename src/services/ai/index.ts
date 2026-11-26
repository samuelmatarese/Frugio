// Mock AI with the mock backend, real edge function with Supabase
// (or EXPO_PUBLIC_AI=http to test the edge function while the rest is still mocked).

import { BACKEND_KIND } from '@/data';

import { createHttpAiService } from './http';
import { createMockAiService } from './mock';
import type { AiService } from './types';

export * from './types';
export { isSupabaseConfigured } from './http';

const useHttp = process.env.EXPO_PUBLIC_AI === 'http' || (BACKEND_KIND === 'supabase' && process.env.EXPO_PUBLIC_AI !== 'mock');

let service: AiService | null = null;

export function getAi(): AiService {
  // TODO(supabase): pass the login JWT, e.g. createHttpAiService(() => supabase.auth.getSession()…)
  service ??= useHttp ? createHttpAiService() : createMockAiService();
  return service;
}
