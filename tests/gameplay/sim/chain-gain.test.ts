/**
 * Release audit 2026-12-06 R10-3: "Chain ×N: 6% more loot carried" was decided from the chain's multiplier, so it was
 * shown when full storage or the carry cap left the chain nothing. The record now keeps `chainGain`, what the chain
 * really added (banked with it minus banked without it, after the carry cap and storage), and the line is shown
 * only when that is above zero.
 */
import { describe, expect, it } from 'vitest';
import type { BattleResult } from '../../../src/gameplay/sim/battle/types';
import { capacity } from '../../../src/gameplay/sim/resources';
import { applyCommand } from '../../../src/gameplay/sim/village';
import { chainShare } from '../../../src/presentation/ui/battleHud';
import { data, newGame } from './helpers';

const T = Date.UTC(2027, 0, 10, 13);
const topStep = data.raids.chain!.steps.at(-1)!;

function result(bestChain: number | undefined, loot = { acorns: 1000, dew: 1000 }): BattleResult {
  return { stars: 2, destruction: 70, loot, used: { beetle_brute: 20 }, hash: 'h', hallDestroyed: false, ticks: 900, endReason: 'time', ...(bestChain !== undefined ? { bestChain } : {}) } as BattleResult;
}

function settle(r: BattleResult, edit?: (s: ReturnType<typeof newGame>['state']) => void) {
  const { state } = newGame();
  edit?.(state);
  const pending = { id: 'r1', kind: 'attack', at: T - 60_000, opponentName: 'x', setup: { seed: 1, base: { name: 'b', hallLevel: 5, buildings: [] }, army: {}, levels: {} }, deployments: [], result: r, trophies: 0, banked: {}, ticket: 't1', settlement: 'pending', chainGain: { acorns: 999 } };
  const out = applyCommand({ ...state, battleLog: [pending] } as never, { type: 'settleOnlineAttack', ticket: 't1', result: r, trophies: 5 }, T, data);
  if (!out.ok) throw new Error(out.message);
  return out.state.battleLog.at(-1)!;
}

describe('the wreck chain line says what the chain really added (R10-3)', () => {
  it('with room in storage, chainGain is the difference the chain made, and the share shown is of amounts', () => {
    const rec = settle(result(topStep.count), (s) => { s.resources.acorns = 0; s.resources.dew = 0; });
    const plain = settle(result(undefined), (s) => { s.resources.acorns = 0; s.resources.dew = 0; });
    expect(rec.chainGain).toBeDefined();
    for (const k of ['acorns', 'dew'] as const) expect(rec.chainGain![k]).toBe((rec.banked![k] ?? 0) - (plain.banked![k] ?? 0));
    expect(chainShare(rec.chainGain, rec.banked!)).toBeGreaterThan(0);
    expect(chainShare(rec.chainGain, rec.banked!)).toBeLessThanOrEqual(topStep.bonus + 1e-9);
  });

  it('with full storage the chain adds nothing: no chainGain, no line (a planted value is dropped)', () => {
    const rec = settle(result(topStep.count), (s) => { const cap = capacity(s, data); s.resources.acorns = cap.acorns; s.resources.dew = cap.dew; });
    expect(rec.chainGain).toBeUndefined();
    expect(chainShare(rec.chainGain, rec.banked!)).toBe(0);
  });

  it('under the first step, or without a chain, there is no chainGain', () => {
    expect(settle(result(1)).chainGain).toBeUndefined();
    expect(settle(result(undefined)).chainGain).toBeUndefined();
  });

  it('chainShare is 0 for nothing added and never divides by zero', () => {
    expect(chainShare(undefined, { acorns: 10 })).toBe(0);
    expect(chainShare({}, { acorns: 10 })).toBe(0);
    expect(chainShare({ acorns: 10 }, { acorns: 10 })).toBe(0);
    expect(chainShare({ acorns: 6 }, { acorns: 106 })).toBeCloseTo(0.06, 10);
  });
});
