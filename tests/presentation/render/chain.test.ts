import { describe, expect, it } from 'vitest';
import { chainFeel, chainNote, chainTier } from '../../../src/presentation/render/chain';

describe('wreck chains on screen', () => {
  it('a lone wreck is no chain; tiers rise at 2, 3, 5 and 8', () => {
    expect([1, 2, 3, 4, 5, 7, 8, 30].map(chainTier)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('a lone wreck feels as it did before chains, and the answer never shrinks as the chain grows', () => {
    expect(chainFeel(1)).toMatchObject({ shakeMs: 140, shake: 0.0035, slowMs: 0, sparks: 0 });
    for (let n = 1; n < 40; n++) {
      const a = chainFeel(n);
      const b = chainFeel(n + 1);
      for (const k of ['sizePx', 'shakeMs', 'shake', 'slowMs', 'sparks'] as const) expect(b[k]).toBeGreaterThanOrEqual(a[k]);
    }
    // Bounded: a 100-building sweep shakes no harder than the top tier.
    expect(chainFeel(100)).toEqual(chainFeel(8));
    expect(chainFeel(100).shake).toBeLessThan(0.01);
    expect(chainFeel(100).slowMs).toBeLessThanOrEqual(200);
  });

  it('the sting climbs and tops out', () => {
    const notes = Array.from({ length: 14 }, (_, i) => chainNote(i + 2));
    for (let i = 1; i < notes.length; i++) expect(notes[i]).toBeGreaterThanOrEqual(notes[i - 1]);
    expect(notes[0]).toBe(0);
    expect(notes[notes.length - 1]).toBe(24);
  });
});
