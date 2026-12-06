/**
 * Rampage (2026-11-30): the heat of a wreck chain and the budget for burning ruins.
 * Presentation arithmetic only: nothing here reaches the battle rules.
 */
import { describe, expect, it } from 'vitest';
import { FIRE_BURN_MS, FIRE_FADE_MS, fireBudget, fireStrength, flamesFor, flicker, heat } from '../../../src/presentation/render/rampage';

describe('how a wreck chain heats the screen', () => {
  it('heat is 0 below three buildings, rises with the chain and never passes 1', () => {
    expect(heat(0)).toBe(0);
    expect(heat(2)).toBe(0);
    expect(heat(3)).toBeGreaterThan(0);
    for (let n = 3; n < 30; n++) expect(heat(n + 1)).toBeGreaterThanOrEqual(heat(n));
    expect(heat(10)).toBe(1);
    expect(heat(500)).toBe(1);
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
