/**
 * Rampage (2026-11-30): the streak counter, its look and sound steps, and the budget for burning ruins.
 * Presentation arithmetic only: nothing here reaches the battle rules.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FIRE_BURN_MS,
  FIRE_FADE_MS,
  STREAK_LOOK,
  STREAK_NOTES,
  STREAK_SHOWN_FROM,
  Streak,
  fireBudget,
  fireStrength,
  flamesFor,
  flicker,
  heat,
  isMilestone,
  streakNote,
  streakShake,
  streakTier,
} from '../../../src/presentation/render/rampage';

describe('streak (buildings falling in a row)', () => {
  it('counts buildings no more than the window apart, on the battle clock', () => {
    const s = new Streak(30);
    expect(s.hit(100)).toBe(1);
    expect(s.hit(110)).toBe(2);
    expect(s.hit(140)).toBe(3); // exactly the window: still the same streak
    expect(s.live(170)).toBe(3);
    expect(s.live(171)).toBe(0);
    expect(s.hit(171)).toBe(1); // one tick late: a new streak
    expect(s.best).toBe(3);
  });

  it('several buildings on one tick all count, and nothing is live before the first', () => {
    const s = new Streak(30);
    expect(s.live(0)).toBe(0);
    expect([s.hit(5), s.hit(5), s.hit(5)]).toEqual([1, 2, 3]);
  });

  it('the same ticks always give the same streaks (a replay shows what the raid showed)', () => {
    const ticks = [12, 20, 31, 80, 81, 82, 140, 300, 305];
    const run = () => {
      const s = new Streak(30);
      return ticks.map((t) => s.hit(t));
    };
    expect(run()).toEqual(run());
    expect(run()).toEqual([1, 2, 3, 1, 2, 3, 1, 1, 2]);
  });
});

describe('how a streak shows', () => {
  it('the counter starts at the second building and steps up at 5 and 10', () => {
    expect(STREAK_SHOWN_FROM).toBe(2);
    expect([1, 2, 4, 5, 9, 10, 40].map(streakTier)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect(STREAK_LOOK[1].px).toBeLessThan(STREAK_LOOK[2].px);
    expect(STREAK_LOOK[2].px).toBeLessThan(STREAK_LOOK[3].px);
  });

  it('every fifth building is a milestone', () => {
    expect([1, 4, 5, 6, 10, 15, 16].filter(isMilestone)).toEqual([5, 10, 15]);
  });

  it('heat is 0 below three buildings, rises with the streak and never passes 1', () => {
    expect(heat(0)).toBe(0);
    expect(heat(2)).toBe(0);
    expect(heat(3)).toBeGreaterThan(0);
    for (let n = 3; n < 30; n++) expect(heat(n + 1)).toBeGreaterThanOrEqual(heat(n));
    expect(heat(10)).toBe(1);
    expect(heat(500)).toBe(1);
  });

  it('the shake grows with the streak but stays under the Keep collapse (0.009)', () => {
    const base = 0.0035;
    expect(streakShake(base, 1)).toBe(base);
    expect(streakShake(base, 0)).toBe(base);
    expect(streakShake(base, 4)).toBeGreaterThan(base);
    for (const n of [1, 5, 9, 50, 1000]) expect(streakShake(0.007, n)).toBeLessThan(0.009);
  });

  it('the koto stab climbs one step per building, on notes the sound engine has already rendered', () => {
    for (let n = 2; n < 40; n++) expect(streakNote(n + 1)).toBeGreaterThanOrEqual(streakNote(n));
    expect(streakNote(2)).toBe(STREAK_NOTES[0]);
    expect(streakNote(999)).toBe(STREAK_NOTES[STREAK_NOTES.length - 1]);
    // `prewarm` in audio/sound.ts renders these koto pitches after the first tap: a streak never pays for a new buffer mid-raid.
    const src = readFileSync('src/presentation/audio/sound.ts', 'utf8');
    const koto = /const koto = \[([^\]]+)\]/.exec(src)![1].split(',').map((x) => Number(x.trim()));
    for (const n of STREAK_NOTES) expect(koto).toContain(n);
  });
});

describe('burning ruins stay inside a budget', () => {
  it('low burns fewer ruins with one flame each and sends nothing up; reduced motion sends nothing up either', () => {
    const high = fireBudget('high', false);
    const low = fireBudget('low', false);
    expect(low.maxBurning).toBeLessThan(high.maxBurning);
    expect(low.maxFlames).toBe(1);
    expect(low.embers).toBe(false);
    // The ground light is additive (a batch break per image under WebGL): high only.
    expect(low.glow).toBe(false);
    expect(high.glow).toBe(true);
    expect(high.embers).toBe(true);
    expect(fireBudget('high', true).embers).toBe(false);
  });

  it('flames per ruin follow its size, within the budget', () => {
    const high = fireBudget('high', false);
    expect(flamesFor(1, high)).toBe(1);
    expect(flamesFor(2, high)).toBe(2);
    expect(flamesFor(5, high)).toBe(high.maxFlames);
    expect(flamesFor(5, fireBudget('low', false))).toBe(1);
  });

  it('a fire rises, burns, then sinks to nothing after the fade', () => {
    const born = 1000;
    const dieAt = born + FIRE_BURN_MS;
    expect(fireStrength(born, born, dieAt)).toBe(0);
    expect(fireStrength(born + 100, born, dieAt)).toBeGreaterThan(0);
    expect(fireStrength(born + 100, born, dieAt)).toBeLessThan(1);
    expect(fireStrength(born + 5000, born, dieAt)).toBe(1);
    expect(fireStrength(dieAt + FIRE_FADE_MS / 2, born, dieAt)).toBeCloseTo(0.5);
    expect(fireStrength(dieAt + FIRE_FADE_MS, born, dieAt)).toBe(0);
    // Retired early by the budget: it sinks from that moment.
    expect(fireStrength(born + 3000 + FIRE_FADE_MS, born, born + 3000)).toBe(0);
  });

  it('flames flicker a little and stand still with reduced motion', () => {
    for (let t = 0; t < 3000; t += 37) {
      const f = flicker(t, 1.3, false);
      expect(Math.abs(f.sx - 1)).toBeLessThanOrEqual(0.07 + 1e-9);
      expect(Math.abs(f.sy - 1)).toBeLessThanOrEqual(0.2 + 1e-9);
      expect(Math.abs(f.dx)).toBeLessThanOrEqual(1.2 + 1e-9);
      expect(flicker(t, 1.3, true)).toEqual({ sx: 1, sy: 1, dx: 0 });
    }
  });
});
