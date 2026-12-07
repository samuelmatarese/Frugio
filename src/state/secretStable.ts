// Easter egg: whether the secret stable (app/(auth)/stable.tsx) is unlocked.
// The stable is a protected route: closed, the router never opens it, not even as the fallback
// when signed out (which would otherwise depend on how expo-router sorts route names).
// Signing in as «horse» opens it; leaving the stable closes it again.

import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

export function setStableOpen(value: boolean): void {
  if (open === value) return;
  open = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => open;

export function useStableOpen(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
