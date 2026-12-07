/**
 * Blueprint audit 2026-11-27 FUZ-2. CPU part (rules 11): a wall ring touching a building leaves a melee warrior no
 * standable goal tile, and every such warrior used to run a failed whole-map path search each tick (27x to ~870x the
 * battle's CPU). Rule part (battle rules 12, release audit 2026-12-06 INT-04): the touching ring used to protect
 * nothing (warriors walked through it and the Keep fell sooner than with no walls); now a wall tile in reach is the
 * path goal, so the wall is broken first and the ring delays melee as a ring one tile out does.
 */
import { describe, expect, it } from 'vitest';
import { createBattle, result, step } from '../../../src/gameplay/sim/battle/battle';
import { pathSearchCount } from '../../../src/gameplay/sim/battle/pathfind';
import type { BaseLayout, BattleSetup, Deployment } from '../../../src/gameplay/sim/battle/types';
import { defaultData as data } from '../../../src/gameplay/sim/data';

const hall = 'elder_toadstool';
const wall = 'bramble_hedge';

/** A Keep with a closed wall ring `gap` tiles away from it (gap 0 = touching), and nothing else. */
function base(gap: number | null, keep = 3, wallLevel?: number): BaseLayout {
  const b: BaseLayout['buildings'] = [{ id: 'k', type: hall, level: keep, x: 20, y: 20 }];
  const size = data.buildings[hall].size;
  const wl = wallLevel ?? data.buildings[wall].levels.at(-1)!.level;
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

function play(troop: string, n: number, gap: number | null, wallLevel?: number) {
  const setup: BattleSetup = { seed: 3, base: base(gap, 3, wallLevel), army: { [troop]: n }, levels: { [troop]: 1 }, infiltration: true };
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
  const wallsDown = sim.buildings.filter((b) => b.kind === 'hedge' && b.destroyed).length;
  return { wallsDown, summary: { ticks: r.ticks, stars: r.stars, destruction: r.destruction, hall: r.hallDestroyed, end: r.endReason, destroyed, hp, troops: h }, searches: pathSearchCount() - before };
}

describe('FUZ-2: walls touching a building', () => {
  // Rules 11 (taken before the CPU change, commit f367ac1c) for the record: the touching ring (gap 0) let the Keep fall
  // at tick 323, sooner than no walls (337), with no wall damaged. Rules 12 pins below; gap 1 and no walls unchanged.
  const PINNED: Record<string, unknown> = {
    'hedgehog_roller:null': { ticks: 337, stars: 3, destruction: 100, hall: true, end: 'destroyed', destroyed: 'k', hp: 0, troops: 2994598077 },
    'hedgehog_roller:0': { ticks: 1800, stars: 0, destruction: 0, hall: false, end: 'time', destroyed: '', hp: 585567, troops: 3618470150 },
    'hedgehog_roller:1': { ticks: 1800, stars: 0, destruction: 0, hall: false, end: 'time', destroyed: '', hp: 827435, troops: 2065325447 },
    'beetle_brute:0': { ticks: 1800, stars: 0, destruction: 0, hall: false, end: 'time', destroyed: '', hp: 599580, troops: 2302326098 },
  };
  for (const [troop, n, gap] of [['hedgehog_roller', 20, null], ['hedgehog_roller', 20, 0], ['hedgehog_roller', 20, 1], ['beetle_brute', 4, 0]] as const) {
    it(`${n} ${troop}, max-level ring ${gap ?? 'none'}: pinned result (rules 12)`, () => {
      expect(play(troop, n, gap).summary).toEqual(PINNED[`${troop}:${gap}`]);
    });
  }

  it('a touching ring delays melee warriors by at least the time to break a wall, as a ring one tile out does', () => {
    for (const [troop, n] of [['hedgehog_roller', 20], ['beetle_brute', 4]] as const) {
      for (const wl of [1, 3]) {
        const open = play(troop, n, null, wl);
        const touching = play(troop, n, 0, wl);
        const out = play(troop, n, 1, wl);
        const label = `${troop} walls level ${wl}`;
        expect(touching.wallsDown, label).toBeGreaterThan(0); // a wall was broken, not walked through
        expect(touching.summary.hall, label).toBe(true);
        expect(touching.summary.ticks, label).toBeGreaterThan(open.summary.ticks);
        // Measured 2026-12-07: within 2 ticks of the ring one tile out (345/345, 377/377, 774/772, 858/856).
        expect(Math.abs(touching.summary.ticks - out.summary.ticks), label).toBeLessThanOrEqual(10);
      }
    }
  });

  it('the touching ring runs no whole-map search per tick', () => {
    const out = play('hedgehog_roller', 20, 0);
    // One search per warrior per new target at most, not one per warrior per tick (it was thousands).
    expect(out.searches).toBeLessThan(200);
  });
});
