/** Owner decision D-A: the regional price table the owner enters in the store consoles stays current. */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { countriesByTier, STORE_FLOOR_USD, TIER_MULTIPLIER, tierOf, tierPrice } from '../../src/backend/payments/regionalPrices';

describe('regional prices', () => {
  it('docs/store/REGIONAL_PRICES.md matches the catalog and the tiers (npm run prices:regional)', () => {
    expect(() => execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', 'tools/store/regional-prices.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('no country is in two tiers, and every code is ISO alpha-2', () => {
    const all = Object.values(countriesByTier()).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const c of all) expect(c).toMatch(/^[A-Z]{2}$/);
    expect(tierOf('GB')).toBe('A');
  });

  it('tiers only ever lower a price, in order, down to the store floor', () => {
    expect(TIER_MULTIPLIER.A).toBe(1);
    expect(TIER_MULTIPLIER.B).toBeGreaterThan(TIER_MULTIPLIER.C);
    expect(TIER_MULTIPLIER.C).toBeGreaterThan(TIER_MULTIPLIER.D);
    for (const usd of [0.99, 3.49, 69.99]) {
      const [a, b, c, d] = (['A', 'B', 'C', 'D'] as const).map((t) => tierPrice(usd, t, STORE_FLOOR_USD));
      expect(a).toBe(usd);
      expect(b).toBeLessThanOrEqual(a!);
      expect(c).toBeLessThanOrEqual(b!);
      expect(d).toBeLessThanOrEqual(c!);
      expect(d).toBeGreaterThanOrEqual(STORE_FLOOR_USD);
    }
  });
});
