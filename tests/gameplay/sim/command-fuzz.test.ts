/**
 * Release audit 2026-12-06 RT-3 (promoted from docs/audit/release-2026-12-06/evidence/redteam-fuzz.test.ts.txt): every
 * player command with 27 hostile values per field, at Keep 1 and on the Keep 8 and Keep 15 save fixtures. Prototype
 * keys (`constructor`, `__proto__`) used to pass `data.troops[x]` and throw in `train`, `dismiss`, `research` and
 * `topUp` (fixed with blueprint FUZ-1 and FUZ-6). Done when: zero throws, zero non-finite resources, zero unsaveable
 * villages and zero gain, at all three Keeps.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserialize, serialize } from '../../../src/gameplay/sim/save';
import { economyHash, PLAYER_COMMANDS } from '../../../src/gameplay/sim/serverEconomy';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { applyCommand, type Command } from '../../../src/gameplay/sim/village';
import { data, newGame } from './helpers';

const SHINOBI = 'hedgehog_roller';
const weird: unknown[] = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '', null, undefined, NaN, Infinity, -Infinity, -1, 0, 0.5, 1.5, 1e308, -1e308, 2 ** 53, '1', '1e3', true, false, [], [1], {}, { valueOf: 1 }, ['b1'], { length: 5 }];
const fields: Record<string, string[]> = {
  place: ['buildingType', 'x', 'y', 'pay'], move: ['id', 'x', 'y'], upgrade: ['id', 'pay'], temper: ['buildingType', 'temper'], cancel: ['id'], collect: ['id'], clear: ['id'],
  train: ['troop', 'count'], trainArmy: ['army'], dismiss: ['troop', 'count'], cancelTraining: ['index', 'troop', 'count'], skipTraining: [], research: ['troop'], cancelResearch: ['troop'], skipResearch: ['troop'],
  skip: ['id'], topUp: ['then'], openDailyChest: ['entropy'], scout: ['paid'], trialEnd: ['tier', 'record'], trialAlternate: [], abandonBattle: ['record'], setProfile: ['under18', 'ageBand'], buySkin: ['skin'],
  claimTask: ['id', 'kind'], claimTier: ['tier', 'track'], claimAchievement: ['id'], claimStipend: [], setLocalTime: ['minutes'], claimCalendar: [], bountyEnd: ['eventKey', 'record'], rematchEnd: ['defenseId', 'record'], drillEnd: ['record'], claimKeepSeal: [], chooseHero: ['hero'],
};
const base: Record<string, Record<string, unknown>> = {
  place: { buildingType: 'hedge', x: 3, y: 3 }, move: { id: 'b1', x: 5, y: 5 }, upgrade: { id: 'b1' }, train: { troop: SHINOBI, count: 1 }, dismiss: { troop: SHINOBI, count: 1 }, cancelTraining: { index: 0, count: 1 },
  topUp: { then: { type: 'train', troop: SHINOBI, count: 1 } }, claimTier: { tier: 1, track: 'free' }, claimTask: { id: 'x', kind: 'daily' },
  trialEnd: { tier: 1, record: { setup: { seed: 1, army: {} }, deployments: [] } }, drillEnd: { record: { setup: { seed: 1 }, deployments: [] } }, abandonBattle: { record: { setup: {}, deployments: [] } },
};
const finite = (s: VillageState) => Object.values(s.resources).every((v) => Number.isFinite(v));
const worth = (v: VillageState) => v.resources.acorns + v.resources.dew + v.resources.nightsap + v.resources.moonstones * 1000;

function villages(): { name: string; s: VillageState; now: number }[] {
  const { state, clock } = newGame({ acorns: 1000, dew: 1000, moonstones: 500 });
  const out = [{ name: 'Keep 1', s: deserialize(serialize({ ...state, army: { [SHINOBI]: 3 } }, clock.now()), data), now: clock.now() + 1000 }];
  for (const f of ['v24-keep8.json', 'v24-keep15.json']) {
    const raw = JSON.parse(readFileSync(`tests/fixtures/saves/${f}`, 'utf8'));
    const s = deserialize(raw, data);
    out.push({ name: f, s, now: s.lastSeenAt + 1000 });
  }
  return out;
}

describe('command fuzz (RT-3)', () => {
  it('covers every player command', () => {
    expect([...PLAYER_COMMANDS].filter((c) => !(c in fields))).toEqual([]);
  });

  for (const { name, s, now } of villages()) {
    it(`${name}: hostile fields never throw, never mint, never leave a village that cannot be saved`, () => {
      const hashBefore = economyHash(s);
      const problems: string[] = [];
      for (const [type, fs] of Object.entries(fields)) {
        for (const f of fs) for (const w of weird) {
          const variants: Record<string, unknown>[] = [{ type, ...(base[type] ?? {}), [f]: w }];
          if (type === 'topUp') for (const sub of ['troop', 'count', 'id', 'buildingType', 'pay', 'type', 'x', 'y']) variants.push({ type, then: { type: 'train', troop: SHINOBI, count: 1, x: 3, y: 3, [sub]: w } }, { type, then: { type: 'place', buildingType: 'hedge', x: 3, y: 3, [sub]: w } }, { type, then: { type: 'upgrade', id: 'b1', [sub]: w } });
          for (const cmd of variants) {
            const label = `${JSON.stringify(cmd).slice(0, 120)}|${String(w)}`;
            let r;
            try { r = applyCommand(s, cmd as unknown as Command, now, data); } catch (e) { problems.push(`threw ${label}: ${(e as Error).message.slice(0, 80)}`); continue; }
            if (!r.ok) continue;
            if (!finite(r.state)) problems.push(`non-finite ${label}`);
            try { deserialize(serialize(r.state, now), data); } catch (e) { problems.push(`unsaveable ${label}: ${(e as Error).message.slice(0, 80)}`); }
            // Spending is expected; minting is not. A hostile value may only do what a sane one does.
            if (worth(r.state) > worth(s) && type !== 'collect' && type !== 'openDailyChest' && type !== 'claimCalendar' && type !== 'claimStipend' && type !== 'claimTask' && type !== 'claimTier' && type !== 'claimAchievement' && type !== 'claimKeepSeal' && type !== 'cancel' && type !== 'cancelTraining' && type !== 'cancelResearch' && type !== 'dismiss') problems.push(`gained ${label}`);
          }
        }
      }
      expect(economyHash(s)).toBe(hashBefore);
      expect(problems).toEqual([]);
    }, 120_000);
  }
});
