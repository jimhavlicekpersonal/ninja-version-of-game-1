/**
 * Rampage (2026-11-30): what a raid shows when buildings fall one after another, and which ruins burn.
 *
 * Presentation only. Everything here is read from the battle state (the tick a building fell on) and
 * never written back: no battle rule, record or reward depends on a streak, so `SIM_RULES`, saves and
 * the server are untouched and a replay shows the same streaks as the live raid. A streak is a true
 * count (honesty rule): `×4` means four buildings fell with no more than `STREAK_SECONDS` of battle
 * clock between one and the next. The clock is the battle's own (ticks), so the Speed button, the
 * Keep's slow motion and a slow phone do not change what counts.
 *
 * Pure (no Phaser, no DOM): `BattleScene` asks, `ruinFires.ts` draws.
 */

/** Battle seconds a streak survives without another building falling. */
export const STREAK_SECONDS = 3;
/** The counter shows from the second building. */
export const STREAK_SHOWN_FROM = 2;

/** Counts buildings that fall in a row. Walls and traps never reach it (the scene filters them). */
export class Streak {
  private count = 0;
  private lastTick = -Infinity;
  /** The longest streak of this battle. */
  best = 0;

  constructor(readonly windowTicks: number) {}

  /** A building fell on `tick`; returns the streak it belongs to (1: the first of a new one). */
  hit(tick: number): number {
    if (tick - this.lastTick > this.windowTicks) this.count = 0;
    this.count++;
    this.lastTick = tick;
    if (this.count > this.best) this.best = this.count;
    return this.count;
  }

  /** The streak still running on `tick` (0 once the window has passed). */
  live(tick: number): number {
    return tick - this.lastTick <= this.windowTicks ? this.count : 0;
  }
}

/** How loud a streak is: 0 below the counter, then gold (2-4), orange (5-9), vermilion (10 and up). */
export type StreakTier = 0 | 1 | 2 | 3;

export function streakTier(n: number): StreakTier {
  if (n < STREAK_SHOWN_FROM) return 0;
  if (n < 5) return 1;
  if (n < 10) return 2;
  return 3;
}

/** Every fifth building of a streak lands harder (great drum, a beat of slow motion). */
export function isMilestone(n: number): boolean {
  return n >= 5 && n % 5 === 0;
}

/** Counter colour and size (CSS px before the player's text scale) per tier. */
export const STREAK_LOOK: Readonly<Record<Exclude<StreakTier, 0>, { color: string; px: number }>> = {
  1: { color: '#ffe08a', px: 20 },
  2: { color: '#ffa040', px: 26 },
  3: { color: '#ff5a40', px: 32 },
};

/** 0..1: how hot the raid runs at streak `n` (the glow at the screen's edges, the extra drums). */
export function heat(n: number): number {
  if (n < 3) return 0;
  return Math.min(1, (n - 2) / 8);
}

/** Camera shake for a fallen building, growing with the streak and capped (never past the Keep's own shake). */
export function streakShake(base: number, n: number): number {
  return Math.min(0.008, base * (1 + 0.12 * Math.min(8, Math.max(0, n - 1))));
}

/** MIDI notes of the koto stab over each building of a streak: up the in scale on E, one step per building. */
export const STREAK_NOTES: readonly number[] = [64, 65, 69, 71, 72, 76, 77, 81, 83, 84, 88];

export function streakNote(n: number): number {
  return STREAK_NOTES[Math.min(STREAK_NOTES.length - 1, Math.max(0, n - STREAK_SHOWN_FROM))];
}

// ------------------------------------------------------------------------------------------- fires

/** How many ruins burn at once, and how many flames a ruin gets, by quality profile. */
export interface FireBudget {
  /** Ruins at full burn; when one more catches, the oldest starts sinking (it is gone `FIRE_FADE_MS` later). */
  maxBurning: number;
  /** Flames on one ruin at most. */
  maxFlames: number;
  /** Rising embers and smoke (never with reduced motion). */
  embers: boolean;
  /**
   * A light on the ground under the flames. It is an additive image, and every blend-mode change between two sprites
   * ends a WebGL batch (one more draw call each way), so the low profile leaves it out.
   */
  glow: boolean;
}

export function fireBudget(profile: 'high' | 'low', reducedMotion: boolean): FireBudget {
  if (profile === 'low') return { maxBurning: 4, maxFlames: 1, embers: false, glow: false };
  return { maxBurning: 12, maxFlames: 3, embers: !reducedMotion, glow: true };
}

/** Flames for a footprint of `size` tiles: one on a 1-tile ruin, up to the budget on a large one. */
export function flamesFor(size: number, budget: FireBudget): number {
  return Math.max(1, Math.min(budget.maxFlames, Math.round(size)));
}

/** A fire burns this long (real ms), then sinks over `FIRE_FADE_MS` and is removed (the ruin's own painted embers remain). */
export const FIRE_BURN_MS = 16_000;
export const FIRE_FADE_MS = 2_500;

/**
 * A flame's strength: 0 before `born`, rising over 350 ms, 1 while it burns, sinking to 0 over the
 * fade once `dieAt` has passed (`dieAt` is the natural end, or earlier when the budget retired it).
 */
export function fireStrength(now: number, born: number, dieAt: number): number {
  if (now <= born) return 0;
  const rise = Math.min(1, (now - born) / 350);
  if (now <= dieAt) return rise;
  return rise * Math.max(0, 1 - (now - dieAt) / FIRE_FADE_MS);
}

/** One flame's flicker: scale and sway around 1/0, from the scene clock and a per-flame phase. Still with reduced motion. */
export function flicker(now: number, phase: number, reduced: boolean): { sx: number; sy: number; dx: number } {
  if (reduced) return { sx: 1, sy: 1, dx: 0 };
  const a = Math.sin(now / 83 + phase * 2.4);
  const b = Math.sin(now / 131 + phase * 5.1);
  return { sx: 1 - 0.07 * a, sy: 1 + 0.14 * a + 0.06 * b, dx: 1.2 * b };
}
