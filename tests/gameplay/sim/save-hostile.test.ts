/**
 * Release audit 2026-12-06 RT-4 (promoted from docs/audit/release-2026-12-06/evidence/redteam-save.test.ts.txt): a
 * hostile device save (an edited file or a pasted export code) is either loaded with finite, bounded values or kept
 * and offered back as damaged (an Error starting "Save data", or NewerSaveError). None throws a raw TypeError, none
 * hangs (the 100,000-item training queue used to), and `-1` or `0.5` is not a version.
 */
import { describe, expect, it } from 'vitest';
import { LOAD_AMOUNT_MAX, LOAD_HONOR_MAX, NewerSaveError, SAVE_VERSION, TRAINING_QUEUE_MAX, deserialize, serialize } from '../../../src/gameplay/sim/save';
import { advance, applyCommand } from '../../../src/gameplay/sim/village';
import { data, newGame } from './helpers';

const SHINOBI = 'hedgehog_roller';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = Record<string, any>;
function baseFile(): { file: J; now: number } {
  const { state, clock } = newGame({ acorns: 5000, dew: 5000, moonstones: 100 });
  const s = { ...state, army: { [SHINOBI]: 2 } };
  const now = clock.now() + 60_000;
  return { file: JSON.parse(JSON.stringify(serialize(s, now))), now };
}
const nonFinite = (v: unknown, path = ''): string[] => {
  if (typeof v === 'number') return Number.isFinite(v) ? [] : [path];
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => nonFinite(x, `${path}.${k}`));
  return [];
};

describe('hostile device saves (RT-4)', () => {
  const { file: f0, now } = baseFile();
  const muts: [string, (f: J) => void][] = [
    ['res 1e308', (f) => { f.village.resources.acorns = 1e308; f.village.resources.dew = 1e308; f.village.resources.moonstones = 1e308; }],
    ['res null', (f) => { f.village.resources.acorns = null; }],
    ['res negative huge', (f) => { f.village.resources.acorns = -1e308; }],
    ['res string', (f) => { f.village.resources.acorns = '999999'; }],
    ['res float', (f) => { f.village.resources.acorns = 0.1; }],
    ['res missing', (f) => { delete f.village.resources.dew; }],
    ['future lastSeen', (f) => { f.village.lastSeenAt = now + 1e13; f.savedAt = now + 1e13; }],
    ['past lastSeen', (f) => { f.village.lastSeenAt = -1e15; f.savedAt = -1e15; }],
    ['negative timers', (f) => { f.village.buildings[0].upgrade = { toLevel: 2, startedAt: -1e15, endsAt: -1e14, cost: {} }; }],
    ['timer ends before start', (f) => { f.village.buildings[0].upgrade = { toLevel: 2, startedAt: now, endsAt: now - 5, cost: {} }; }],
    ['timer 1e308', (f) => { f.village.buildings[0].upgrade = { toLevel: 2, startedAt: now, endsAt: 1e308, cost: { acorns: 1e308 } }; }],
    ['timer toLevel 999', (f) => { f.village.buildings[0].upgrade = { toLevel: 999, startedAt: now - 10, endsAt: now - 5, cost: {} }; }],
    ['building level 999', (f) => { f.village.buildings[0].level = 999; }],
    ['building level -5', (f) => { f.village.buildings[0].level = -5; }],
    ['building level 1.5', (f) => { f.village.buildings[0].level = 1.5; }],
    ['building unknown type', (f) => { f.village.buildings[0].type = 'constructor'; }],
    ['building x null', (f) => { f.village.buildings[0].x = null; f.village.buildings[0].y = 1e9; }],
    ['dup building ids', (f) => { f.village.buildings.push({ ...f.village.buildings[0] }); }],
    ['50 keeps', (f) => { for (let i = 0; i < 50; i++) f.village.buildings.push({ ...f.village.buildings.find((b: J) => b.type === 'elder_toadstool'), id: 'k' + i }); }],
    ['collector stored 1e308', (f) => { for (const b of f.village.buildings) if (b.collector) b.collector = { stored: 1e308, accrueFrom: -1e15 }; }],
    ['collector stored -1e9', (f) => { for (const b of f.village.buildings) if (b.collector) b.collector = { stored: -1e9, accrueFrom: now + 1e12 }; }],
    ['army 1e308', (f) => { f.village.army = { [SHINOBI]: 1e308 }; }],
    ['army negative', (f) => { f.village.army = { [SHINOBI]: -5 }; }],
    ['army float', (f) => { f.village.army = { [SHINOBI]: 2.5 }; }],
    ['army proto', (f) => { f.village.army = JSON.parse('{"__proto__": 5, "constructor": 5}'); }],
    ['training junk', (f) => { f.village.training = [{ troop: 'constructor', startedAt: 0, endsAt: 1, cost: { acorns: -1e308 } }, null, 5]; }],
    ['training negative cost', (f) => { f.village.training = [{ troop: SHINOBI, startedAt: now, endsAt: now + 1e7, cost: { dew: 1e300, moonstones: 1e6 } }]; }],
    ['training 1e5 items', (f) => { f.village.training = Array.from({ length: 1e5 }, () => ({ troop: SHINOBI, startedAt: 0, endsAt: 1, cost: { dew: 1e300 } })); }],
    ['armyPaid huge', (f) => { f.village.armyPaid = { [SHINOBI]: { n: 2, cost: { dew: 1e308, acorns: 1e308, moonstones: 1e308 } } }; }],
    ['trophies -1e308', (f) => { f.village.trophies = -1e308; }],
    ['trophies 1e308', (f) => { f.village.trophies = 1e308; }],
    ['shield 1e308', (f) => { f.village.shieldUntil = 1e308; }],
    ['nextId null', (f) => { f.village.nextId = null; f.village.nextSeed = -1; f.village.seed = 1.5; }],
    ['pass points 1e308', (f) => { f.village.pass.points = 1e308; f.village.pass.premium = 1; }],
    ['stipend huge', (f) => { f.village.stipend = { left: 1e308, jade: 1e308, lastDay: -1e9 }; }],
    ['trials best 1e308', (f) => { f.village.trials = { best: 1e308, alternate: 0, failedTier: 0 }; }],
    ['purchases forged', (f) => { f.village.purchases = [{ id: 'x', productId: 'nope', usd: 1e308, at: 0, grants: { moonstones: 1e308 } }]; }],
    ['research levels 999', (f) => { f.village.research = { levels: { [SHINOBI]: 999 }, active: [{ troop: SHINOBI, toLevel: 9999, startedAt: 0, endsAt: 1, cost: {} }] }; }],
    ['stats null', (f) => { for (const k of Object.keys(f.village.stats)) f.village.stats[k] = null; }],
    ['logs wrong type', (f) => { f.village.battleLog = {}; f.village.defenseLog = 'x'; }],
    ['village null', (f) => { f.village = null; }],
    ['village array', (f) => { f.village = []; }],
    ['buildings null entries', (f) => { f.village.buildings = [null, 5, 'x']; }],
    ['grove null', (f) => { f.village.grove = null; }],
    ['grove reinforcements huge', (f) => { f.village.grove.reinforcements = { [SHINOBI]: 1e308 }; f.village.grove.reinforcementLevels = { [SHINOBI]: 999 }; }],
    ['version newer', (f) => { f.version = SAVE_VERSION + 1; }],
    ['version 1e308', (f) => { f.version = 1e308; }],
    ['version null', (f) => { f.version = null; }],
    ['version -1', (f) => { f.version = -1; }],
    ['version 0.5', (f) => { f.version = 0.5; }],
    ['version 1 with current body', (f) => { f.version = 1; }],
    ['version string', (f) => { f.version = '24'; }],
    ['localTime junk', (f) => { f.village.localTime = { offsetMinutes: 1e308, setAt: 1e308 }; }],
    ['daily junk', (f) => { f.village.daily = { lastDay: 1e308, streak: 1e308, salt: -1 }; }],
    ['calendar junk', (f) => { f.village.calendar = { day: 1e308, cycles: -5, lastDay: 'x' }; }],
    ['scout junk', (f) => { f.village.scout = { seed: 'x' }; f.village.pendingBattle = { at: 1e308, setup: null }; }],
  ];

  for (const [name, mutate] of muts) {
    it(name, () => {
      const f = JSON.parse(JSON.stringify(f0));
      mutate(f);
      const t0 = performance.now();
      let s;
      try {
        s = deserialize(JSON.parse(JSON.stringify(f)), data);
      } catch (e) {
        expect(e instanceof NewerSaveError || (e instanceof Error && e.message.startsWith('Save data')), `${name}: ${String(e)}`).toBe(true);
        expect(performance.now() - t0).toBeLessThan(2000);
        return;
      }
      expect(performance.now() - t0).toBeLessThan(2000);
      expect(nonFinite({ r: s.resources, a: s.army, t: s.trophies })).toEqual([]);
      for (const v of Object.values(s.resources)) expect(Math.abs(v)).toBeLessThanOrEqual(LOAD_AMOUNT_MAX);
      expect(Math.abs(s.trophies)).toBeLessThanOrEqual(LOAD_HONOR_MAX);
      expect(s.training.length).toBeLessThanOrEqual(TRAINING_QUEUE_MAX);
      const a = advance(s, now + 3_600_000, data).state;
      for (const cmd of [{ type: 'train', troop: SHINOBI, count: 3 }, { type: 'dismiss', troop: SHINOBI, count: 1 }, { type: 'skipTraining' }, { type: 'cancelTraining', index: 0, count: 99 }] as never[]) {
        const r = applyCommand(a, cmd, now + 3_600_001, data);
        if (r.ok) expect(nonFinite(r.state.resources)).toEqual([]);
      }
    });
  }

  it('the bounds sit far above what the data lets play reach', () => {
    const caps = data.raids.storageLootCapByHall ?? [];
    expect(Math.max(0, ...caps) * 1000).toBeLessThan(LOAD_AMOUNT_MAX);
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(1);
  });
});
