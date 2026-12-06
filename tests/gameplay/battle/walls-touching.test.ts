/**
 * Blueprint audit 2026-11-27 FUZ-2 (CPU part only): a wall ring touching a building leaves a melee warrior no goal
 * tile, and every such warrior used to run a failed whole-map path search each tick (27x to ~870x the battle's
 * CPU). `findPath` now answers "no goal tile exists" without searching. The battle must play exactly as before (no
 * SIM_RULES change): the pinned results below were taken from the code before the change.
 * The rule defect itself (the touching ring protects nothing) is open and needs a rules bump.
 */
import { describe, expect, it } from 'vitest';
import { createBattle, result, step } from '../../../src/gameplay/sim/battle/battle';
import { pathSearchCount } from '../../../src/gameplay/sim/battle/pathfind';
import type { BaseLayout, BattleSetup, Deployment } from '../../../src/gameplay/sim/battle/types';
import { defaultData as data } from '../../../src/gameplay/sim/data';

const hall = 'elder_toadstool';
const wall = 'bramble_hedge';

/** A Keep with a closed wall ring `gap` tiles away from it (gap 0 = touching), and nothing else. */
function base(gap: number | null, keep = 3): BaseLayout {
  const b: BaseLayout['buildings'] = [{ id: 'k', type: hall, level: keep, x: 20, y: 20 }];
  const size = data.buildings[hall].size;
  const wl = data.buildings[wall].levels.at(-1)!.level;
  if (gap !== null) {
    const k = gap + 1;
    let i = 0;
    for (let y = 20 - k; y < 20 + size + k; y++) {
      for (let x = 20 - k; x < 20 + size + k; x++) {
        if (x === 20 - k || y === 20 - k || x === 20 + size + k - 1 || y === 20 + size + k - 1) b.push({ id: `w${i++}`, type: wall, level: wl, x, y });
      }
    }
  }
  return { name: `gap${gap}`, hallLevel: keep, buildings: b };
}

function play(troop: string, n: number, gap: number | null) {
  const setup: BattleSetup = { seed: 3, base: base(gap), army: { [troop]: n }, levels: { [troop]: 1 }, infiltration: true };
  const sim = createBattle(setup, data);
  const p = sim.entry!.points[0];
  const deps: Deployment[] = Array.from({ length: n }, () => ({ tick: 0, troop, x: p.x, y: p.y }));
  const before = pathSearchCount();
  while (!sim.ended) step(sim, sim.tick === 0 ? deps : undefined);
  const r = result(sim);
  const destroyed = sim.buildings.filter((b) => b.destroyed).map((b) => b.id).sort().join(',');
  const hp = sim.buildings.reduce((s, b) => s + b.hp, 0);
  const troops = sim.troops.map((t) => `${t.dead ? 'd' : 'a'}${t.x.toFixed(6)},${t.y.toFixed(6)},${t.hp}`).join(';');
  let h = 2166136261;
  for (let i = 0; i < troops.length; i++) h = Math.imul(h ^ troops.charCodeAt(i), 16777619) >>> 0;
  return { summary: { ticks: r.ticks, stars: r.stars, destruction: r.destruction, hall: r.hallDestroyed, end: r.endReason, destroyed, hp, troops: h }, searches: pathSearchCount() - before };
}

describe('FUZ-2: walls touching a building (CPU only, outcomes unchanged)', () => {
  // Taken from the code before the change (commit f367ac1c).
  const PINNED: Record<string, unknown> = {
    'hedgehog_roller:null': { ticks: 337, stars: 3, destruction: 100, hall: true, end: 'destroyed', destroyed: 'k', hp: 0, troops: 2994598077 },
    'hedgehog_roller:0': { ticks: 323, stars: 3, destruction: 100, hall: true, end: 'destroyed', destroyed: 'k', hp: 604880, troops: 4080856837 },
    'hedgehog_roller:1': { ticks: 1800, stars: 0, destruction: 0, hall: false, end: 'time', destroyed: '', hp: 827435, troops: 2065325447 },
    'beetle_brute:0': { ticks: 734, stars: 3, destruction: 100, hall: true, end: 'destroyed', destroyed: 'k', hp: 604880, troops: 1683541059 },
  };
  for (const [troop, n, gap] of [['hedgehog_roller', 20, null], ['hedgehog_roller', 20, 0], ['hedgehog_roller', 20, 1], ['beetle_brute', 4, 0]] as const) {
    it(`${n} ${troop}, ring ${gap ?? 'none'}: same result as before`, () => {
      const out = play(troop, n, gap);
      expect(out.summary).toEqual(PINNED[`${troop}:${gap}`]);
    });
  }

  it('the touching ring runs no whole-map search for a target with no goal tile', () => {
    const out = play('hedgehog_roller', 20, 0);
    // One search per warrior per new target at most, not one per warrior per tick (it was thousands).
    expect(out.searches).toBeLessThan(200);
  });
});
