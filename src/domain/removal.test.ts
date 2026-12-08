import { DISCARD_REASONS, removalPatch, toggleReason } from '.';

describe('removalPatch', () => {
  it('keeps the reason for a discarded product', () => {
    expect(removalPatch('discarded', 'expired')).toEqual({ status: 'discarded', discardReason: 'expired' });
  });

  it('allows discarding without a reason', () => {
    expect(removalPatch('discarded', null)).toEqual({ status: 'discarded', discardReason: null });
  });

  it('drops a reason picked before switching to eaten or given away', () => {
    expect(removalPatch('eaten', 'dislike')).toEqual({ status: 'eaten', discardReason: null });
    expect(removalPatch('givenAway', 'boughtTooMuch')).toEqual({ status: 'givenAway', discardReason: null });
  });
});

describe('toggleReason', () => {
  it('selects a reason and switches to another one', () => {
    expect(toggleReason(null, 'spoiledEarly')).toBe('spoiledEarly');
    expect(toggleReason('spoiledEarly', 'expired')).toBe('expired');
  });

  it('clears the reason when the selected one is tapped again', () => {
    expect(toggleReason('expired', 'expired')).toBeNull();
  });
});

describe('DISCARD_REASONS', () => {
  it('lists the four reasons of the 2 × 2 grid in reading order', () => {
    expect(DISCARD_REASONS).toEqual(['expired', 'spoiledEarly', 'boughtTooMuch', 'dislike']);
  });
});
