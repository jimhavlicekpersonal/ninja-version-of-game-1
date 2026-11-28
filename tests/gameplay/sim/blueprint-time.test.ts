/**
 * Blueprint audit 2026-11-27, time lane (docs/audit/blueprint-2026-11-27/FINDINGS.md TIME-1, TIME-2, DATA-1 to
 * DATA-3): each case is the auditor's reproduction, held as a test.
 */
import { describe, expect, it } from 'vitest';
import { taskEligible } from '../../../src/gameplay/sim/pass';
import { validateVillage } from '../../../src/gameplay/sim/save';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { data, newGame } from './helpers';

describe('TIME-2: a huge saved best Trial tier', () => {
  it('is refused by validateVillage', () => {
    const { state } = newGame();
    expect(validateVillage({ ...state, trials: { ...state.trials, best: 1e8 } }, data)).toContain('bad trials');
    expect(validateVillage({ ...state, trials: { ...state.trials, best: 500 } }, data)).not.toContain('bad trials');
  });

  it('does not make the Trial task check loop once per tier', () => {
    const { state, clock } = newGame();
    const tpl = data.pass.weeklyChallenges.find((t) => t.stat === 'trialsCleared')!;
    const s: VillageState = { ...state, trials: { ...state.trials, best: 1e9 }, buildings: state.buildings.map((b) => (data.buildings[b.type].category === 'hall' ? { ...b, level: 15 } : b)) };
    const t0 = performance.now();
    expect(taskEligible(tpl, 2, s, data, 7, clock.now())).toBe(false);
    // It took about 3 s at 1e9 (linear: 295 ms at 1e8); a capped loop is well under a millisecond.
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
