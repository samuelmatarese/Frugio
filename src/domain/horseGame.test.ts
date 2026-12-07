import {
  advance,
  comboRate,
  createGame,
  dayDurationMs,
  feed,
  fefoRate,
  giveAway,
  isFirstToExpire,
  isHorseLogin,
  musicRate,
  refusalReason,
  POINTS_EAT,
  POINTS_GIVE,
  SLOT_COUNT,
  START_HEARTS,
  type FoodItem,
  type FoodKind,
  type GameState,
} from './horseGame';
import type { Category } from './types';

const item = (id: number, kind: FoodKind, category: Category, daysLeft: number): FoodItem => ({
  id,
  kind,
  category,
  daysLeft,
  shelfDays: 5,
});

/** A game with a known trough: apple (1 day), carrots (3), chicken (2), yoghurt (4). */
function knownGame(): GameState {
  const game = createGame(42);
  game.slots = [
    item(101, 'apple', 'fruit', 1),
    item(102, 'carrots', 'vegetables', 3),
    item(103, 'chicken', 'meat', 2),
    item(104, 'yoghurt', 'dairy', 4),
  ];
  return game;
}

describe('isHorseLogin', () => {
  it('accepts «horse» in any case and with spaces', () => {
    expect(isHorseLogin('horse')).toBe(true);
    expect(isHorseLogin('  HoRsE ')).toBe(true);
  });

  it('ignores real e-mail addresses', () => {
    expect(isHorseLogin('horse@frugio.ch')).toBe(false);
    expect(isHorseLogin('demo@frugio.ch')).toBe(false);
    expect(isHorseLogin('')).toBe(false);
  });
});

describe('createGame', () => {
  it('fills the trough and is deterministic for a seed', () => {
    const a = createGame(7);
    expect(a.slots).toHaveLength(SLOT_COUNT);
    expect(a.slots.every(Boolean)).toBe(true);
    expect(a.hearts).toBe(START_HEARTS);
    expect(createGame(7)).toEqual(a);
    for (const s of a.slots) {
      expect(s!.daysLeft).toBeGreaterThanOrEqual(2);
      expect(s!.daysLeft).toBeLessThanOrEqual(6);
    }
  });

  it('mixes critical and horse-safe food over many items', () => {
    let game = createGame(3);
    const kinds = new Set<string>();
    for (let i = 0; i < 60; i += 1) {
      game.slots.forEach((s) => s && kinds.add(s.category));
      game = giveAway(game, 0).state;
      game = advance(game, 800).state;
    }
    expect(kinds.has('meat') || kinds.has('dairy')).toBe(true);
    expect(kinds.has('fruit') || kinds.has('vegetables') || kinds.has('other')).toBe(true);
  });
});

describe('feed (FEFO combo)', () => {
  it('rewards eating the item that expires first and builds a combo', () => {
    const first = feed(knownGame(), 0);
    expect(first.events).toEqual([{ type: 'eaten', slot: 0, fefo: true, points: POINTS_EAT }]);
    expect(first.state.combo).toBe(1);
    expect(first.state.slots[0]).toBeNull();

    // Chicken (2 days) is next, give it away; then carrots (3 days) with multiplier 3.
    const second = giveAway(first.state, 2);
    expect(second.events[0]).toMatchObject({ type: 'given', fefo: true, points: POINTS_GIVE * 2 });
    const third = feed(second.state, 1);
    expect(third.events[0]).toMatchObject({ type: 'eaten', fefo: true, points: POINTS_EAT * 3 });
    expect(third.state.bestCombo).toBe(3);
    expect(fefoRate(third.state)).toBe(100);
  });

  it('resets the combo when a later item is taken first', () => {
    const game = { ...knownGame(), combo: 4 };
    const { state, events } = feed(game, 1); // carrots, but the apple expires earlier
    expect(events[0]).toMatchObject({ type: 'eaten', fefo: false, points: POINTS_EAT });
    expect(state.combo).toBe(0);
    expect(fefoRate(state)).toBe(0);
  });

  it('refuses critical food (Nr. 11): a heart is lost and the item stays', () => {
    const { state, events } = feed({ ...knownGame(), combo: 2 }, 2);
    expect(events).toEqual([{ type: 'refused', slot: 2, reason: 'critical' }]);
    expect(state.hearts).toBe(START_HEARTS - 1);
    expect(state.combo).toBe(0);
    expect(state.slots[2]?.kind).toBe('chicken');
    expect(state.eaten).toBe(0);
  });

  it('refuses bread and pasta (starch, colic risk), but they can be given away', () => {
    const game = knownGame();
    game.slots[0] = item(106, 'toast', 'other', 1);
    const refused = feed(game, 0);
    expect(refused.events).toEqual([{ type: 'refused', slot: 0, reason: 'starch' }]);
    expect(refused.state.hearts).toBe(START_HEARTS - 1);
    expect(giveAway(game, 0).events[0]).toMatchObject({ type: 'given', fefo: true, points: POINTS_GIVE });
  });

  it('does not change the original state', () => {
    const game = knownGame();
    feed(game, 0);
    expect(game.slots[0]?.kind).toBe('apple');
  });
});

describe('advance', () => {
  it('ages items and sends spoiled ones to the compost', () => {
    const game = knownGame();
    const { state, events } = advance(game, dayDurationMs(0) * 1.5);
    expect(events).toContainEqual({ type: 'composted', slot: 0 });
    expect(events).toContainEqual({ type: 'newDay', day: 2 });
    expect(state.wasted).toBe(1);
    expect(state.hearts).toBe(START_HEARTS - 1);
    expect(state.slots[1]?.daysLeft).toBeCloseTo(1.5);
  });

  it('refills an empty slot after a short pause', () => {
    const eaten = feed(knownGame(), 0).state;
    expect(advance(eaten, 300).state.slots[0]).toBeNull();
    expect(advance(eaten, 800).state.slots[0]).not.toBeNull();
  });

  it('ends the game when the last heart is lost', () => {
    const game = { ...knownGame(), hearts: 1 };
    const { state, events } = advance(game, dayDurationMs(0) * 1.2);
    expect(state.over).toBe(true);
    expect(events).toContainEqual({ type: 'gameOver' });
    expect(feed(state, 1).state).toBe(state);
    expect(advance(state, 1000).state).toBe(state);
  });
});

describe('isFirstToExpire', () => {
  it('counts ties as first and empty slots as never first', () => {
    const game = knownGame();
    game.slots[1] = item(105, 'spinach', 'vegetables', 1);
    expect(isFirstToExpire(game, 0)).toBe(true);
    expect(isFirstToExpire(game, 1)).toBe(true);
    expect(isFirstToExpire(game, 3)).toBe(false);
    game.slots[2] = null;
    expect(isFirstToExpire(game, 2)).toBe(false);
  });
});

describe('dayDurationMs', () => {
  it('speeds up with every 5 rescued items and has a floor', () => {
    expect(dayDurationMs(0)).toBe(2500);
    expect(dayDurationMs(4)).toBe(2500);
    expect(dayDurationMs(5)).toBeLessThan(2500);
    expect(dayDurationMs(10_000)).toBe(900);
  });
});

describe('refusalReason', () => {
  it('lets the horse eat fruit and vegetables only', () => {
    expect(refusalReason({ kind: 'apple', category: 'fruit' })).toBeNull();
    expect(refusalReason({ kind: 'carrots', category: 'vegetables' })).toBeNull();
    expect(refusalReason({ kind: 'milk', category: 'dairy' })).toBe('critical');
    expect(refusalReason({ kind: 'chicken', category: 'meat' })).toBe('critical');
    expect(refusalReason({ kind: 'pasta', category: 'other' })).toBe('starch');
  });
});

describe('musicRate', () => {
  it('starts at normal speed and follows the shorter days up to 1.6', () => {
    expect(musicRate(dayDurationMs(0))).toBe(1);
    expect(musicRate(dayDurationMs(25))).toBeCloseTo(1 / 0.94 ** 5);
    expect(musicRate(dayDurationMs(10_000))).toBe(1.6);
  });
});

describe('comboRate', () => {
  it('rises a semitone per combo step from ×2 and stops at an octave', () => {
    expect(comboRate(1)).toBe(1);
    expect(comboRate(2)).toBe(1);
    expect(comboRate(3)).toBeCloseTo(2 ** (1 / 12));
    expect(comboRate(14)).toBe(2);
    expect(comboRate(40)).toBe(2);
  });
});
