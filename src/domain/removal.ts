// What «Was ist damit passiert?» saves (Figma «10 · Entfernen», Nr. 13).
// The reason («Warum?») is optional and only belongs to «Weggeworfen»: switching to another
// outcome drops it, so a product given away never carries a stale «Abgelaufen».

import type { DiscardReason, Product, ProductStatus } from './types';

export type RemovalOutcome = Exclude<ProductStatus, 'inStock'>;

export function removalPatch(
  outcome: RemovalOutcome,
  reason: DiscardReason | null,
): Pick<Product, 'status' | 'discardReason'> {
  return { status: outcome, discardReason: outcome === 'discarded' ? reason : null };
}

/** Tapping the selected reason again clears it, because the answer is optional. */
export function toggleReason(current: DiscardReason | null, tapped: DiscardReason): DiscardReason | null {
  return current === tapped ? null : tapped;
}
