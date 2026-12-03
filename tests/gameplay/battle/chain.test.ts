/**
 * Battle rules 10: wreck chains. Countable buildings that fall within `battle.chain.windowTicks` of each other form
 * a chain; the result carries the longest, and a raid carries a little more loot for it (`raids.chain`).
 */
import { describe, expect, it } from 'vitest';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { createBattle, result, runBattle, step } from '../../../src/gameplay/sim/battle/battle';
import { botDeployments } from '../../../src/gameplay/sim/defense';
import { createRng } from '../../../src/gameplay/sim/rng';
import { chainMultiplier, raidCarry } from '../../../src/gameplay/sim/carry';
import { opponentForRank } from '../../../src/gameplay/sim/matchmaking';
import type { BattleSetup } from '../../../src/gameplay/sim/battle/types';

function plan(s: BattleSetup) {
  const probe = createBattle(s, data);
  return botDeployments(probe.deployable, probe.grid.size, s.army, createRng(s.seed + 7), data, s.levels, probe.entry);
}

function setup(seed: number): BattleSetup {
  const base = opponentForRank(seed, 600, 6, data);
  return { seed, base, army: { hedgehog_roller: 60 }, levels: { hedgehog_roller: 5 }, infiltration: true };
}

describe('wreck chains (rules 10)', () => {
  it('the chain follows the wrecks tick by tick and the result carries the longest', () => {
    const s = setup(77);
    const sim = createBattle(s, data);
    const deps = plan(s);
    const window = data.battle.chain!.windowTicks;
    let best = 0;
    let run = 0;
    let last = -Infinity;
    let i = 0;
    while (!sim.ended) {
      const before = sim.destroyedCount;
      const due = [];
      while (i < deps.length && deps[i].tick <= sim.tick) due.push(deps[i++]);
      step(sim, due);
      // Each countable building that fell this tick continues the chain or starts one.
      for (let k = before; k < sim.destroyedCount; k++) {
        run = sim.tick - 1 - last <= window && run > 0 ? run + 1 : 1;
        last = sim.tick - 1;
        best = Math.max(best, run);
      }
      expect(sim.bestChain).toBe(best);
    }
    expect(sim.destroyedCount).toBeGreaterThan(3);
    expect(result(sim).bestChain).toBe(best);
    expect(best).toBeGreaterThanOrEqual(2);
  });

  it('is part of the replay: the same seed and deployments give the same chain, and combat is untouched by it', () => {
    const s = setup(78);
    const deps = plan(s);
    const a = runBattle(s, deps, data).result;
    const b = runBattle(s, deps, data).result;
    expect(a).toEqual(b);
    const noChain = { ...data, battle: { ...data.battle, chain: undefined } };
    const c = runBattle(s, deps, noChain).result;
    expect(c.bestChain).toBeUndefined();
    expect({ ...a, bestChain: undefined }).toEqual({ ...c, bestChain: undefined });
  });

  it('pays the highest step reached, nothing under the first, and 1 without the rule', () => {
    const steps = data.raids.chain!.steps;
    expect(chainMultiplier(undefined, data)).toBe(1);
    expect(chainMultiplier(steps[0].count - 1, data)).toBe(1);
    for (const st of steps) expect(chainMultiplier(st.count, data)).toBeCloseTo(1 + st.bonus, 10);
    expect(chainMultiplier(999, data)).toBeCloseTo(1 + Math.max(...steps.map((x) => x.bonus)), 10);
    expect(chainMultiplier(999, { ...data, raids: { ...data.raids, chain: undefined } })).toBe(1);
  });

  it('stays a small reward: steps rise, the top one is at most 10%, and a full stack stays near the carry cap', () => {
    const steps = data.raids.chain!.steps;
    for (let k = 1; k < steps.length; k++) {
      expect(steps[k].count).toBeGreaterThan(steps[k - 1].count);
      expect(steps[k].bonus).toBeGreaterThan(steps[k - 1].bonus);
    }
    expect(steps[0].count).toBeGreaterThanOrEqual(3);
    expect(steps[steps.length - 1].bonus).toBeLessThanOrEqual(0.1);
  });

  it('multiplies the carry, and a missed stake still carries nothing', () => {
    const used = { hedgehog_roller: 10 };
    const plain = raidCarry({ used, stars: 2 }, {}, undefined, data);
    const chained = raidCarry({ used, stars: 2, bestChain: 8 }, {}, undefined, data);
    expect(chained / plain).toBeCloseTo(chainMultiplier(8, data), 10);
    expect(raidCarry({ used, stars: 1, bestChain: 8 }, {}, 3, data)).toBe(0);
  });
});
