/**
 * SCR-09 (2026-11-17 review): the server's ledger names the Season Scroll's end-of-season payout instead of
 * merging it into whatever command first crossed the season's end. The lines still add up to the command's
 * whole difference.
 */
import { describe, expect, it } from 'vitest';
import { commandLedger } from '../../../server/core/villageReplay';
import { passSeasonEndsAt } from '../../../src/gameplay/sim/pass';
import { applyCommand } from '../../../src/gameplay/sim/village';
import { data, newGame } from '../../gameplay/sim/helpers';

function scrollVillage() {
  const { state, clock } = newGame({ acorns: 0, dew: 0, moonstones: 1000 });
  state.pass.points = 20 * data.pass.pointsPerTier;
  state.pass.premium = true;
  const at = clock.now();
  state.purchases.push({ id: 'test:pass1', productId: data.pass.productId, usd: 4.99, at });
  return { state, at };
}

const sum = (lines: ReturnType<typeof commandLedger>, k: string) => lines.filter((l) => l.resource === k).reduce((a, l) => a + l.delta, 0);

describe('SCR-09: the Scroll payout has its own ledger lines', () => {
  it('writes pass_end before the command, and the lines add up to the whole change', () => {
    const { state, at } = scrollVillage();
    const when = passSeasonEndsAt(at, data) + 1000;
    const r = applyCommand(state, { type: 'staffAdjust', resources: { moonstones: -100 } }, when, data);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const after = r.state;
    const lines = commandLedger(state, after, when, 'staffAdjust', '7', data);
    const scroll = lines.filter((l) => l.reason.startsWith('pass_end:'));
    expect(scroll.length).toBeGreaterThan(0);
    expect(scroll[0].reason).toBe(`pass_end:${state.pass.season}`);
    expect(lines.findIndex((l) => l.reason.startsWith('pass_end:'))).toBeLessThan(lines.findIndex((l) => l.reason === 'command:staffAdjust'));
    expect(lines.find((l) => l.reason === 'command:staffAdjust' && l.resource === 'moonstones')?.delta).toBe(-100);
    for (const k of ['acorns', 'dew', 'moonstones']) expect(sum(lines, k)).toBe(Math.round(after.resources[k as 'acorns'] - state.resources[k as 'acorns']));
    // The running balance of a resource's last line is the command's result.
    const lastJade = lines.filter((l) => l.resource === 'moonstones').at(-1)!;
    expect(lastJade.balance).toBe(Math.round(after.resources.moonstones));
  });

  it('writes one command line per resource when no season ended', () => {
    const { state, at } = scrollVillage();
    const r = applyCommand(state, { type: 'staffAdjust', resources: { moonstones: -100 } }, at + 1000, data);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const lines = commandLedger(state, r.state, at + 1000, 'staffAdjust', '7', data);
    expect(lines.map((l) => [l.reason, l.resource, l.delta])).toEqual([['command:staffAdjust', 'moonstones', -100]]);
  });
});
