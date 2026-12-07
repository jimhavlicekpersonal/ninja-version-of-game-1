/**
 * Release audit 2026-12-06 RT-1 (promoted from docs/audit/release-2026-12-06/evidence/redteam-pending.test.ts.txt):
 * battle-end commands saved the client's record fields as sent. Sixty `trialEnd` commands planting
 * `settlement: 'pending'`, a ticket and 180 KB of junk grew a village file from 3.6 KB to 1.86 MB. Fixed by blueprint
 * FUZ-5 (`playedRecord`, 946770b, merged 2026-12-06): the log stays at `battle.maxReplays`, nothing is pending, no junk.
 */
import { describe, expect, it } from 'vitest';
import { MAX_BATTLE_COMMAND_BYTES } from '../../../server/core/village';
import { replayVillage } from '../../../server/core/villageReplay';
import { deserialize, serialize } from '../../../src/gameplay/sim/save';
import { trialBase } from '../../../src/gameplay/sim/trials';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { applyCommand, trialBattleSeed, type Command } from '../../../src/gameplay/sim/village';
import { data, newGame } from './helpers';

const SHINOBI = 'hedgehog_roller';

describe('planted record fields do not stick (RT-1)', () => {
  it('sixty trialEnd commands planting pending records and junk leave a bounded log with neither', () => {
    const { state, clock } = newGame();
    const s: VillageState = deserialize(serialize(state, clock.now()), data);
    const before = JSON.stringify(serialize(s, clock.now())).length;
    const junk = 'x'.repeat(180 * 1024);
    const steps = [];
    for (let i = 0; i < 60; i++) {
      const setup = { seed: trialBattleSeed(s.seed, s.nextSeed + i, 1), base: trialBase(1, data), army: {} };
      const command = { type: 'trialEnd', tier: 1, record: { opponentName: 'x', setup, deployments: [], endTick: 0, settlement: 'pending', ticket: `planted-${i}`, junk } } as unknown as Command;
      expect(JSON.stringify(command).length).toBeLessThan(MAX_BATTLE_COMMAND_BYTES);
      steps.push({ seq: i + 1, clientAt: clock.now() + 1000 + i, command, error: null });
    }
    const now = clock.now() + 100_000;
    const out = replayVillage({ file: serialize(s, clock.now()), at: clock.now(), now, earliest: now - 3_600_000, skewMs: 60_000, steps } as never, data);
    const after = deserialize(out.file!, data);
    expect(after.battleLog.length).toBeLessThanOrEqual(data.battle.maxReplays);
    expect(after.battleLog.filter((r) => r.settlement === 'pending')).toEqual([]);
    expect(after.battleLog.some((r) => 'junk' in r || r.ticket?.startsWith('planted'))).toBe(false);
    expect(JSON.stringify(out.file).length).toBeLessThan(before + 64 * 1024);
  });

  it('prototype-named warriors in a battle setup are refused, never thrown on (RT-3)', () => {
    const { state, clock } = newGame();
    const s: VillageState = deserialize(serialize({ ...state, army: { [SHINOBI]: 2 } }, clock.now()), data);
    for (const key of ['constructor', '__proto__', 'toString']) {
      const army = JSON.parse(`{"${key}": 50, "${SHINOBI}": 1}`);
      const setup = { seed: trialBattleSeed(s.seed, s.nextSeed, 1), base: trialBase(1, data), army };
      const deployments = Array.from({ length: 50 }, (_, i) => ({ tick: i, troop: key, x: 0, y: 0 }));
      const r = applyCommand(s, { type: 'trialEnd', tier: 1, record: { opponentName: 'x', setup, deployments } } as unknown as Command, clock.now() + 1000, data);
      if (r.ok) expect(r.state.army[key as never]).toBeUndefined();
    }
  });
});
