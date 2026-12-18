import { FRESHNESS_LENGTH, freshnessStep } from './freshness';

describe('freshnessStep', () => {
  it('maps days left to the fixed steps of the style tile', () => {
    expect(freshnessStep(-2)).toBe('today');
    expect(freshnessStep(0)).toBe('today');
    expect(freshnessStep(1)).toBe('tomorrow');
    expect(freshnessStep(2)).toBe('days2to3');
    expect(freshnessStep(3)).toBe('days2to3');
    expect(freshnessStep(4)).toBe('days4to7');
    expect(freshnessStep(7)).toBe('days4to7');
    expect(freshnessStep(8)).toBe('fresh');
    expect(freshnessStep(60)).toBe('fresh');
  });

  it('gets longer the more time is left', () => {
    const steps = [0, 1, 2, 5, 9].map((d) => FRESHNESS_LENGTH[freshnessStep(d)]);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(new Set(steps).size).toBe(5);
  });
});
