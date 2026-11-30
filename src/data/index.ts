// Chooses the backend. EXPO_PUBLIC_BACKEND=mock (default) or supabase.
// Supabase is added at the end (docs/supabase-handover.md): implement src/data/supabase/
// with the interfaces in ./types and return it here.

import { createMockBackend } from './mock';
import type { Backend } from './types';

export * from './types';

export const BACKEND_KIND = process.env.EXPO_PUBLIC_BACKEND === 'supabase' ? 'supabase' : 'mock';

let backend: Backend | null = null;

export function getBackend(): Backend {
  if (backend) return backend;
  if (BACKEND_KIND === 'supabase') {
    // TODO(supabase): return createSupabaseBackend();
    console.warn('EXPO_PUBLIC_BACKEND=supabase is not implemented yet, using the mock backend');
  }
  backend = createMockBackend();
  return backend;
}
