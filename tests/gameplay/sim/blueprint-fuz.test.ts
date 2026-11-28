/**
 * Blueprint audit 2026-11-27, fuzz lane (docs/audit/blueprint-2026-11-27/FINDINGS.md FUZ-1, FUZ-3 to FUZ-6):
 * each case is the auditor's reproduction, held as a test.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { armyHousing, housingCapacity, takeFromArmy, troopUnlock } from '../../../src/gameplay/sim/army';
import { drillArmy } from '../../../src/gameplay/sim/drill';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { deserialize, serialize } from '../../../src/gameplay/sim/save';
import { trialBase } from '../../../src/gameplay/sim/trials';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { advance, applyCommand, type Command } from '../../../src/gameplay/sim/village';
import { must, newGame, pointDeploys } from './helpers';

const PROTO_KEYS = ['hasOwnProperty', 'constructor', 'toString', 'valueOf', '__proto__'];

function fixture(name: string): VillageState {
  return deserialize(JSON.parse(readFileSync(resolve(__dirname, `../../fixtures/saves/${name}.json`), 'utf8')), data);
}

function allFinite(army: Record<string, number>): boolean {
  return Object.entries(army).every(([t, n]) => Object.hasOwn(data.troops, t) && Number.isInteger(n) && n >= 0);
}

describe('FUZ-1: a prototype-key warrior id never reaches the army', () => {
  for (const key of PROTO_KEYS) {
    it(`abandonBattle deploying "${key}" leaves the army whole and the camps limited`, () => {
      let s = fixture('v24-keep8');
      const now = s.lastSeenAt + 1000;
      const poison = { type: 'abandonBattle', record: { at: now, opponentName: 'x', setup: { seed: 1, base: { name: 'x', hallLevel: 1, buildings: [] }, army: {} }, deployments: [{ tick: 0, troop: key, x: 0, y: 0 }] } } as unknown as Command;
      const r = applyCommand(s, poison, now, data);
      if (r.ok) s = r.state;
      expect(allFinite(s.army)).toBe(true);
      expect(Number.isFinite(armyHousing(s.army, data))).toBe(true);
      // The camps stay limited: training far beyond the camps and the next-army queue is refused in the end.
      s.resources.acorns = 1e7;
      s.resources.dew = 1e7;
      let refused = false;
      for (let i = 0; i < 30 && !refused; i++) {
        const t = applyCommand(s, { type: 'train', troop: 'hedgehog_roller', count: 40 }, now + 1 + i, data);
        if (t.ok) s = t.state;
        else refused = true;
      }
      expect(refused).toBe(true);
      const later = applyCommand(s, { type: 'collect', id: 'nope' }, now + 30 * 86_400_000, data);
      const settled = later.ok ? later.state : s;
      expect(armyHousing(settled.army, data)).toBeLessThanOrEqual(housingCapacity(settled, data));
    });
  }

  it('takeFromArmy ignores inherited names and counts that are not whole numbers', () => {
    const s = fixture('v24-keep8');
    const before = JSON.stringify(s.army);
    takeFromArmy(s, 'hasOwnProperty', 1);
    takeFromArmy(s, 'constructor', 'function x() {}1' as unknown as number);
    const t = Object.keys(s.army)[0];
    takeFromArmy(s, t, Number.NaN);
    takeFromArmy(s, t, 0.5);
    expect(JSON.stringify(s.army)).toBe(before);
    expect(allFinite(s.army)).toBe(true);
  });

  it('a saved army preset keeps only real warriors', () => {
    const s = fixture('v24-keep8');
    const r = applyCommand(s, { type: 'saveArmyPreset', name: 'p', army: { constructor: 5, toString: 2, hedgehog_roller: 3 } }, s.lastSeenAt + 1000, data);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const preset = r.state.armyPresets.at(-1)!;
    expect(Object.keys(preset.army)).toEqual(['hedgehog_roller']);
  });
});

describe('FUZ-6: malformed commands are refused, never thrown', () => {
  const proto = ['hasOwnProperty', 'constructor', '__proto__', 'toString'];
  const weird: unknown[] = [null, undefined, 1, 'x', [], {}, { toString: 1 }, Number.NaN, Infinity];
  const okSetup = { seed: 1, base: { name: 'x', hallLevel: 1, buildings: [] }, army: {} };
  const cases: unknown[] = [
    null,
    42,
    'train',
    {},
    { type: '' },
    ...proto.map((type) => ({ type })),
    ...proto.flatMap((troop) => [
      { type: 'train', troop, count: 1 },
      { type: 'trainArmy', army: { [troop]: 1 } },
      { type: 'research', troop },
      { type: 'dismiss', troop, count: 1 },
      { type: 'topUp', then: { kind: 'train', troop, count: 1 } },
      { type: 'topUp', then: { kind: 'research', troop } },
      { type: 'topUp', then: { kind: 'place', buildingType: troop, x: 1, y: 1 } },
      { type: 'place', buildingType: troop, x: 1, y: 1 },
      { type: 'upgrade', id: troop },
      { type: 'cancelResearch', troop },
      { type: 'skipResearch', troop },
      { type: 'buySkin', skin: troop },
      { type: 'claimAchievement', id: troop },
      { type: 'claimTask', id: troop, kind: 'daily' },
    ]),
    ...weird.flatMap((v) => [
      { type: 'train', troop: v, count: v },
      { type: 'trainArmy', army: v },
      { type: 'saveArmyPreset', name: v, army: { hedgehog_roller: 1 } },
      { type: 'saveArmyPreset', name: 'p', army: v },
      { type: 'research', troop: v },
      { type: 'dismiss', troop: v, count: v },
      { type: 'topUp', then: v },
      { type: 'battleProgress', pending: v },
      { type: 'trialEnd', tier: 1, record: v },
      { type: 'drillEnd', record: v },
      { type: 'abandonBattle', record: v },
      { type: 'abandonBattle', record: { at: 1, opponentName: 'x', setup: v, deployments: v } },
      { type: 'trialEnd', tier: v, record: { at: 1, opponentName: 'x', setup: okSetup, deployments: [v] } },
      { type: 'move', id: v, x: v, y: v },
      { type: 'upgrade', id: v },
      { type: 'collect', id: v },
      { type: 'cancelTraining', index: v, troop: v, count: v },
      { type: 'claimTier', tier: v, track: v },
      { type: 'setLocalTime', minutes: v },
      { type: 'chat', text: v },
    ]),
  ];
  it(`${cases.length} malformed commands never throw and never leave a damaged village`, () => {
    const s = fixture('v24-keep8');
    const now = s.lastSeenAt + 1000;
    const thrown: string[] = [];
    for (const c of cases) {
      try {
        const r = applyCommand(s, c as Command, now, data);
        expect(typeof r.ok).toBe('boolean');
        if (r.ok) expect(allFinite(r.state.army)).toBe(true);
      } catch (e) {
        thrown.push(`${JSON.stringify(c)}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    expect(thrown).toEqual([]);
  });
});

describe('FUZ-3: a save whose tasks, Season Scroll, calendar or stipend has the wrong shape is offered back as damaged', () => {
  const raw = (name: string) => JSON.parse(readFileSync(resolve(__dirname, `../../fixtures/saves/${name}.json`), 'utf8'));
  const cases: [string, string, unknown][] = [
    ['v21-keep8', 'tasks', 'x'],
    ['v24-keep8', 'pass', []],
    ['v23-keep8', 'calendar', [1, 2, 3]],
    ['v24-keep8', 'stipend', 'x'],
    ['v24-keep8', 'tasks', { day: 0, week: 0 }],
    ['v24-keep8', 'pass', { season: 1, points: 0, premium: false, claimedFree: 'x', claimedPremium: [] }],
    ['v24-keep8', 'calendar', { claimed: 'x', lastDay: -1, cycles: 0 }],
  ];
  for (const [file, field, value] of cases) {
    it(`${file} with ${field} = ${JSON.stringify(value)}`, () => {
      const f = raw(file);
      f.village[field] = value;
      expect(() => deserialize(f, data)).toThrow(/damaged/i);
    });
  }
  it('every shipped fixture still loads', () => {
    for (const name of ['v21-keep8', 'v22-keep8', 'v23-keep8', 'v24-keep8', 'v24-keep15']) expect(() => fixture(name)).not.toThrow();
  });
});

describe('FUZ-4: the drill army does not depend on the device language', () => {
  it('picks the filler warrior by code-unit order, whatever localeCompare says', () => {
    const s = fixture('v24-keep15');
    // Every warrior open: the Keep and the Dojo at their top level.
    for (const b of s.buildings) if (b.type === 'burrow_barracks' || data.buildings[b.type].category === 'hall') b.level = data.buildings[b.type].levels.at(-1)!.level;
    const open = Object.keys(data.troops).filter((t) => troopUnlock(s, t, data).unlocked);
    const pair = open.flatMap((a) => open.filter((b) => a < b && data.troops[a].housing === data.troops[b].housing).map((b) => [a, b] as const))[0];
    expect(pair).toBeDefined();
    s.army = { [pair[0]]: 1, [pair[1]]: 6 };
    const plain = drillArmy(s, data);
    const original = String.prototype.localeCompare;
    // A language whose collation orders these two ids the other way (Czech, Slovak, Hausa, Igbo do for some pairs).
    String.prototype.localeCompare = function (this: string, other: string) {
      return -original.call(this, other);
    } as typeof original;
    let flipped: Record<string, number>;
    try {
      flipped = drillArmy(s, data);
    } finally {
      String.prototype.localeCompare = original;
    }
    expect(flipped).toEqual(plain);
  });
});

describe('FUZ-5: a stored battle record holds checked fields only', () => {
  it('drillEnd with an Infinity end tick, a ticket and junk deployments stores what was played, and it survives a save', () => {
    const g = newGame({ acorns: 5000, dew: 5000 });
    let s = must(g.state, { type: 'place', buildingType: 'burrow_barracks', x: 2, y: 2 }, g.clock.now());
    s = must(s, { type: 'place', buildingType: 'army_camp', x: 6, y: 2 }, g.clock.now());
    g.clock.advanceSeconds(60);
    const now = g.clock.now();
    const real = drillArmy(advance(s, now, data).state, data);
    const setup = { seed: 9, base: trialBase(1, data, 0), army: real };
    const deployments: unknown[] = [...pointDeploys(setup, Object.keys(real)[0], 10), { tick: Infinity, troop: 'hedgehog_roller', x: -0, y: 1 }, { tick: 5, troop: 'hedgehog_roller', x: Number.NaN, y: 1, extra: 1 }];
    const record = { at: now, opponentName: 'x', setup, deployments, endTick: Infinity, ticket: 'forged', settlement: 'pending', leagueBonus: { moonstones: 999 } };
    const r = applyCommand(s, { type: 'drillEnd', record } as unknown as Command, now, data);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const stored = r.state.battleLog.at(-1)! as unknown as Record<string, unknown>;
    expect(stored.ticket).toBeUndefined();
    expect(stored.settlement).toBeUndefined();
    expect(stored.leagueBonus).toBeUndefined();
    expect(stored.endTick).toBeUndefined();
    const deps = stored.deployments as Record<string, unknown>[];
    expect(deps).toHaveLength(10);
    for (const d of deps) expect(Object.keys(d).sort()).toEqual(['tick', 'troop', 'x', 'y']);
    // What is stored is what a save gives back.
    const round = deserialize(JSON.parse(JSON.stringify(serialize(r.state, now))), data);
    expect(round.battleLog.at(-1)).toEqual(r.state.battleLog.at(-1));
  });
});
