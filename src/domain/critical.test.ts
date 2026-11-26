import { isCritical } from './critical';
import { CATEGORIES, type Category } from './types';

describe('isCritical', () => {
  it.each<Category>(['meat', 'fish', 'dairy', 'readyMeals'])('is true for %s', (category) => {
    expect(isCritical({ category })).toBe(true);
  });

  it.each<Category>(['vegetables', 'fruit', 'sauces', 'drinks', 'other'])('is false for %s', (category) => {
    expect(isCritical({ category })).toBe(false);
  });

  it('covers every category', () => {
    const critical = CATEGORIES.filter((category) => isCritical({ category }));
    expect(critical).toEqual(['meat', 'fish', 'dairy', 'readyMeals']);
  });
});
