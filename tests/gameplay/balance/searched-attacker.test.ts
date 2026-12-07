/**
 * Beast Mode 2026-11-21 GT-11 step 2 (slow, `npm run test:slow`): a searched attacker (every Infiltration Point ×
 * formation × wave order × two seeds, `tools/balance/search.ts`) with a same-Keep capped army does not wipe a
 * same-Keep base at its caps. If it did, a competent player would farm three stars wherever the raid bots do not.
 *
 * Release audit 2026-12-06 GT-11a: every formation is searched on every run (the whole search took about 45 s on
 * rules 11; the old "over 25 minutes" no longer holds), so the Keep 8 'file'/'tanks' wipe recorded on 2026-11-23
 * (100% against the 95% gate) is machine-checked here. Re-measured on rules 11 (2026-12-07): best attacks Keep 8
 * 52% (file/rush), Keep 12 72% (file/reserve), Keep 15 60%. `SEARCH_FORMATIONS=together` keeps the quick search.
 */
import { describe, expect, it } from 'vitest';
import { cappedArmy, cappedBase, searchAttack } from '../../../tools/balance/search';

const BASES = 1;
const FORMATIONS = process.env.SEARCH_FORMATIONS === 'together' ? (['together'] as const) : undefined;

describe('searched attacker against capped same-Keep bases', () => {
  for (const keep of [8, 12, 15]) {
    it(`Keep ${keep}: the best searched attack over every formation stays at or under 95% destruction`, () => {
      const { army, levels } = cappedArmy(keep);
      for (let b = 0; b < BASES; b++) {
        const setup = { seed: 7000 + keep * 13 + b, base: cappedBase(keep, b), army, levels, infiltration: true };
        const r = searchAttack(setup, undefined, [setup.seed, setup.seed + 1], FORMATIONS ? [...FORMATIONS] : undefined);
        expect(r.tried).toBeGreaterThan(FORMATIONS ? 12 : 36);
        expect(r.destruction, `Keep ${keep} base ${b}: ${r.order}/${r.formation} at point ${r.point}`).toBeLessThanOrEqual(95);
      }
    }, 600_000);
  }
});
