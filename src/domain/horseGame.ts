// Easter egg «Hü, Ross!»: signing in as «horse» opens a secret stable with a minigame.
// Pure game logic, no React. The game reuses the app's own rules:
// - FEFO (first expired, first out): rescuing the item that expires first raises the combo.
// - Nr. 11: isCritical() decides what the horse may eat. Horses are herbivores and adult horses are
//   lactose intolerant, so meat, fish, dairy and ready meals must be given away, not eaten.
//   Bread and pasta are given away too: starch can give horses colic.
// Deliberately not exported from src/domain/index.ts so the easter egg stays out of sight.

import { isCritical } from './critical';
import type { Category } from './types';

export type FoodKind =
  | 'apple'
  | 'carrots'
  | 'spinach'
  | 'toast'
  | 'pasta'
  | 'milk'
  | 'yoghurt'
  | 'chicken'
  | 'mincedMeat';

export const FOODS: readonly { kind: FoodKind; category: Category }[] = [
  { kind: 'apple', category: 'fruit' },
  { kind: 'carrots', category: 'vegetables' },
  { kind: 'spinach', category: 'vegetables' },
  { kind: 'toast', category: 'other' },
  { kind: 'pasta', category: 'other' },
  { kind: 'milk', category: 'dairy' },
  { kind: 'yoghurt', category: 'dairy' },
  { kind: 'chicken', category: 'meat' },
  { kind: 'mincedMeat', category: 'meat' },
];

/** Starchy food is bad for horses (colic risk): give it away, like critical food. */
const STARCHY: readonly FoodKind[] = ['toast', 'pasta'];

export type RefusalReason = 'critical' | 'starch';

/** Why the horse will not eat this, or null if it may. */
export function refusalReason(food: Pick<FoodItem, 'kind' | 'category'>): RefusalReason | null {
  if (isCritical(food)) return 'critical';
  if (STARCHY.includes(food.kind)) return 'starch';
  return null;
}

export interface FoodItem {
  id: number;
  kind: FoodKind;
  category: Category;
  /** Game days until the item spoils (fractional). */
  daysLeft: number;
  /** Shelf life when it appeared, for the progress bar. */
  shelfDays: number;
}

export type GameEvent =
  | { type: 'eaten'; slot: number; fefo: boolean; points: number }
  | { type: 'given'; slot: number; fefo: boolean; points: number }
  | { type: 'refused'; slot: number; reason: RefusalReason }
  | { type: 'composted'; slot: number }
  | { type: 'newDay'; day: number }
  | { type: 'gameOver' };

export interface GameState {
  /** Internal state of the seeded random generator. */
  rng: number;
  nextId: number;
  slots: (FoodItem | null)[];
  /** Milliseconds until an empty slot gets a new item. */
  refillMs: number[];
  /** Game days since the start (fractional). */
  day: number;
  score: number;
  /** Rescues in FEFO order in a row; the multiplier is max(1, combo). */
  combo: number;
  bestCombo: number;
  hearts: number;
  eaten: number;
  given: number;
  wasted: number;
  fefoHits: number;
  over: boolean;
}

export const SLOT_COUNT = 4;
export const START_HEARTS = 3;
export const POINTS_EAT = 10;
export const POINTS_GIVE = 5;
const REFILL_MS = 700;
const START_DAY_MS = 2500;
const MIN_DAY_MS = 900;
// ASSUMPTION: about one item in three is critical; enough to make swiping matter, not so many
// that the horse goes hungry.
const CRITICAL_SHARE = 0.35;

/** The secret login: «horse», ignoring case and spaces around it. Any password works. */
export const isHorseLogin = (email: string): boolean => email.trim().toLowerCase() === 'horse';

/** How long one game day lasts: 6 % faster for every 5 rescued items, never below 0.9 s. */
export function dayDurationMs(rescued: number): number {
  return Math.max(MIN_DAY_MS, START_DAY_MS * 0.94 ** Math.floor(rescued / 5));
}

/**
 * Playback rate of the music: it follows the game clock, so the music gallops faster (and higher)
 * as the days get shorter. 1.0 at the start, at most 1.6.
 */
export function musicRate(dayMs: number): number {
  return Math.min(1.6, Math.max(1, START_DAY_MS / dayMs));
}

/** Playback rate of the combo jingle: one semitone higher per combo step from ×2, at most an octave. */
export function comboRate(combo: number): number {
  return 2 ** (Math.min(Math.max(combo - 2, 0), 12) / 12);
}

export const multiplier = (state: Pick<GameState, 'combo'>): number => Math.max(1, state.combo);

/** Share of rescues that took the item expiring first, 0–100. */
export function fefoRate(state: Pick<GameState, 'eaten' | 'given' | 'fefoHits'>): number {
  const rescued = state.eaten + state.given;
  return rescued === 0 ? 0 : Math.round((state.fefoHits / rescued) * 100);
}

/** mulberry32: small seeded generator, so tests are deterministic. Returns [value 0..1, next state]. */
function random(rng: number): [number, number] {
  const next = (rng + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

function spawn(state: GameState): FoodItem {
  const [r1, s1] = random(state.rng);
  const [r2, s2] = random(s1);
  const [r3, s3] = random(s2);
  state.rng = s3;
  const pool = FOODS.filter((f) => isCritical(f) === r1 < CRITICAL_SHARE);
  const food = pool[Math.floor(r2 * pool.length)];
  // 2 to 6 game days, so items in the trough expire in a different order than they appeared.
  const shelfDays = 2 + r3 * 4;
  return { id: state.nextId++, kind: food.kind, category: food.category, daysLeft: shelfDays, shelfDays };
}

export function createGame(seed: number): GameState {
  const state: GameState = {
    rng: seed | 0,
    nextId: 1,
    slots: [],
    refillMs: Array.from({ length: SLOT_COUNT }, () => 0),
    day: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    hearts: START_HEARTS,
    eaten: 0,
    given: 0,
    wasted: 0,
    fefoHits: 0,
    over: false,
  };
  state.slots = Array.from({ length: SLOT_COUNT }, () => spawn(state));
  return state;
}

const copy = (state: GameState): GameState => ({
  ...state,
  slots: state.slots.map((s) => (s ? { ...s } : null)),
  refillMs: [...state.refillMs],
});

function loseHeart(state: GameState, events: GameEvent[]) {
  state.hearts -= 1;
  state.combo = 0;
  if (state.hearts <= 0) {
    state.hearts = 0;
    state.over = true;
    events.push({ type: 'gameOver' });
  }
}

/** Lets time pass: items age, spoiled ones go to the compost, empty slots refill. */
export function advance(previous: GameState, ms: number): { state: GameState; events: GameEvent[] } {
  if (previous.over || ms <= 0) return { state: previous, events: [] };
  const state = copy(previous);
  const events: GameEvent[] = [];
  const days = ms / dayDurationMs(state.eaten + state.given);

  const dayBefore = Math.floor(state.day);
  state.day += days;
  if (Math.floor(state.day) > dayBefore) events.push({ type: 'newDay', day: Math.floor(state.day) + 1 });

  state.slots.forEach((item, slot) => {
    if (item) {
      item.daysLeft -= days;
      if (item.daysLeft <= 0 && !state.over) {
        state.slots[slot] = null;
        state.refillMs[slot] = REFILL_MS;
        state.wasted += 1;
        events.push({ type: 'composted', slot });
        loseHeart(state, events);
      }
    } else if (!state.over) {
      state.refillMs[slot] -= ms;
      if (state.refillMs[slot] <= 0) state.slots[slot] = spawn(state);
    }
  });
  return { state, events };
}

/** True if no other item in the trough expires earlier. */
export function isFirstToExpire(state: GameState, slot: number): boolean {
  const item = state.slots[slot];
  if (!item) return false;
  return state.slots.every((other) => !other || other.daysLeft >= item.daysLeft);
}

function rescue(previous: GameState, slot: number, how: 'eaten' | 'given'): { state: GameState; events: GameEvent[] } {
  const state = copy(previous);
  const fefo = isFirstToExpire(state, slot);
  state.combo = fefo ? state.combo + 1 : 0;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  if (fefo) state.fefoHits += 1;
  const points = (how === 'eaten' ? POINTS_EAT : POINTS_GIVE) * multiplier(state);
  state.score += points;
  state[how] += 1;
  state.slots[slot] = null;
  state.refillMs[slot] = REFILL_MS;
  return { state, events: [{ type: how, slot, fefo, points }] };
}

/** Tap: the horse eats the item. Critical and starchy items are refused and cost a heart; they stay. */
export function feed(previous: GameState, slot: number): { state: GameState; events: GameEvent[] } {
  const item = previous.slots[slot];
  if (previous.over || !item) return { state: previous, events: [] };
  const reason = refusalReason(item);
  if (reason) {
    const state = copy(previous);
    const events: GameEvent[] = [{ type: 'refused', slot, reason }];
    loseHeart(state, events);
    return { state, events };
  }
  return rescue(previous, slot, 'eaten');
}

/** Swipe up: the item goes to the neighbours. Works for everything, but eating is worth more. */
export function giveAway(previous: GameState, slot: number): { state: GameState; events: GameEvent[] } {
  if (previous.over || !previous.slots[slot]) return { state: previous, events: [] };
  return rescue(previous, slot, 'given');
}
