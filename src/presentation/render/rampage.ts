/**
 * Rampage (2026-11-30): which ruins burn and how hot a raid runs on screen.
 *
 * Presentation only, read from the battle state and never written back. The count itself is the wreck chain's
 * (battle rules 10, `BattleSim.chain`; its stamp, sound and shake are in `chain.ts`). When Rampage was merged
 * on 2026-12-06 its own streak counter, koto stab and extra drums were left out: the wreck chain and the
 * adaptive battle music (`audio/music.ts`) already do those jobs, and two counters would disagree.
 *
 * Pure (no Phaser, no DOM): `BattleScene` asks, `ruinFires.ts` draws.
 */

/** 0..1: how hot the raid runs at a wreck chain of `n` (the glow at the screen's edges, nothing else). */
export function heat(n: number): number {
  if (n < 3) return 0;
  return Math.min(1, (n - 2) / 8);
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
