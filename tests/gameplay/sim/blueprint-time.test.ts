/**
 * Blueprint audit 2026-11-27, time lane (docs/audit/blueprint-2026-11-27/FINDINGS.md TIME-1, TIME-2, DATA-1 to
 * DATA-3): each case is the auditor's reproduction, held as a test.
 */
import { describe, expect, it } from 'vitest';
import type { BattleSetup } from '../../../src/gameplay/sim/battle/types';
import { calendarEndsWithLook, calendarView, localDayIndex } from '../../../src/gameplay/sim/calendar';
import { taskEligible } from '../../../src/gameplay/sim/pass';
import { deserialize, serialize, validateVillage } from '../../../src/gameplay/sim/save';
import { trialBase, trialCatchUpTier } from '../../../src/gameplay/sim/trials';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { advance, applyCommand, createNewVillage, trialBattleSeed, type Command } from '../../../src/gameplay/sim/village';
import { repairClockAhead } from '../../../src/gameplay/sim/clockRepair';
import { computeOfflineProgress } from '../../../src/gameplay/sim/offline';
import { chestReady } from '../../../src/gameplay/sim/daily';
import { collectorAmount } from '../../../src/gameplay/sim/resources';
import { stipendStatus } from '../../../src/gameplay/sim/stipend';
import { data, entryDeployments, newGame } from './helpers';

describe('DATA-1: a Trial catch-up clear counts every tier it passed', () => {
  it('a Keep 10 player clearing the catch-up tier counts all the tiers up to it', () => {
    const { state, clock } = newGame({ acorns: 0, dew: 0 });
    const troop = 'hedgehog_roller';
    const lv: Record<string, number> = {};
    for (const [id, d] of Object.entries(data.troops)) lv[id] = d.levels.length;
    const s0: VillageState = { ...state, research: { ...state.research, levels: lv }, army: { [troop]: 400 }, buildings: state.buildings.map((b) => (data.buildings[b.type].category === 'hall' ? { ...b, level: 10 } : b)) };
    const tier = trialCatchUpTier(s0.trials, 10, data)!;
    expect(tier).toBeGreaterThan(1);
    const setup = { seed: trialBattleSeed(s0.seed, s0.nextSeed, tier), base: trialBase(tier, data, 0), army: s0.army, levels: { [troop]: lv[troop] } };
    const deployments = entryDeployments(setup as BattleSetup, [[troop, 400]]);
    const r = applyCommand(s0, { type: 'trialEnd', tier, record: { at: clock.now(), opponentName: 'x', setup, deployments } } as Command, clock.now(), data);
    if (!r.ok) throw new Error(r.message);
    expect(r.state.trials.best).toBe(tier);
    expect(r.state.stats.trialsCleared).toBe(tier);
  });

  it('a save that lost the count is repaired on load, without finishing a running task', () => {
    const { state, clock } = newGame();
    const s: VillageState = structuredClone(state);
    s.trials = { ...s.trials, best: 29 };
    s.stats.trialsCleared = 1;
    s.tasks.dayBaseline.trialsCleared = 1;
    s.tasks.weekBaseline.trialsCleared = 0;
    const back = deserialize(JSON.parse(JSON.stringify(serialize(s, clock.now()))), data);
    expect(back.stats.trialsCleared).toBe(29);
    // The tasks' progress (count minus baseline) is what it was: 0 today, 1 this week.
    expect(back.stats.trialsCleared - back.tasks.dayBaseline.trialsCleared).toBe(0);
    expect(back.stats.trialsCleared - back.tasks.weekBaseline.trialsCleared).toBe(1);
  });
});

describe('DATA-3: the calendar promises a look on day 28 only while day 28 gives one', () => {
  it('a look until every look is owned, then Jade and no promise', () => {
    const { state, clock } = newGame();
    const def = data.daily.calendar!;
    const first = calendarView(state, clock.now(), 1, data)!;
    expect(calendarEndsWithLook(first)).toBe(true);
    const s = structuredClone(state);
    s.calendar = { claimed: 0, lastDay: -1, cycles: 6 };
    s.cosmetics.owned = [...s.cosmetics.owned, ...def.days.flatMap((d) => (d.skin ? [d.skin] : [])), ...(def.skins ?? [])];
    const late = calendarView(s, clock.now(), 1, data)!;
    expect(late.days.at(-1)!.reward).toEqual({ moonstones: def.repeatJade });
    expect(calendarEndsWithLook(late)).toBe(false);
  });
});

describe('TIME-1: a session with the device date a year ahead, then corrected, does not freeze the village', () => {
  const D = 86_400_000;
  it('chest, calendar, stipend, collectors, the upgrade started then and the task day all work the next real day', () => {
    const t0 = Date.UTC(2026, 10, 20, 9, 0, 0);
    let s = createNewVillage(t0, data);
    s = { ...s, resources: { ...s.resources, moonstones: 500 }, profile: { ...s.profile, under18: false, ageBand: 'adult' } };
    let placed = false;
    for (let x = 1; x < data.economy.mapSize - 3 && !placed; x++) {
      for (let y = 1; y < data.economy.mapSize - 3 && !placed; y++) {
        const r = applyCommand(s, { type: 'place', buildingType: 'acorn_orchard', x, y }, t0, data);
        if (r.ok) {
          s = r.state;
          placed = true;
        }
      }
    }
    expect(placed).toBe(true);
    s = advance(s, t0 + 3_600_000, data).state;
    const run = (st: VillageState, cmd: Command, at: number) => {
      const r = applyCommand(st, cmd, at, data);
      if (!r.ok) throw new Error(`${cmd.type}: ${r.message}`);
      return r.state;
    };
    let now = t0 + D;
    s = computeOfflineProgress(s, now, data, { botRaids: false }).state;
    s = run(s, { type: 'openDailyChest', entropy: 1 }, now);
    s = run(s, { type: 'claimCalendar' }, now);
    s = run(s, { type: 'grantPurchase', productId: 'clan_stipend', transactionId: 't1', verified: true }, now);
    s = run(s, { type: 'claimStipend' }, now);
    // Day 3: the device date is a year ahead for one session.
    const wrong = t0 + 2 * D + 365 * D;
    s = computeOfflineProgress(s, wrong, data, { botRaids: false }).state;
    s = run(s, { type: 'openDailyChest', entropy: 2 }, wrong);
    s = run(s, { type: 'claimCalendar' }, wrong);
    s = run(s, { type: 'claimStipend' }, wrong);
    const mint = s.buildings.find((b) => b.type === 'acorn_orchard')!;
    const c = applyCommand(s, { type: 'collect', id: mint.id }, wrong, data);
    if (c.ok) s = c.state;
    s = run(s, { type: 'upgrade', id: mint.id }, wrong);
    const buildMs = s.buildings.find((b) => b.id === mint.id)!.upgrade!.endsAt - wrong;
    // The date is corrected; the next real day.
    now = t0 + 3 * D;
    // The device's load path (GameController.load): the repair, then the offline catch-up.
    const fixed = structuredClone(s);
    expect(repairClockAhead(fixed, now, data)).toBeGreaterThan(300 * D);
    s = computeOfflineProgress(fixed, now, data, { botRaids: false }).state;
    // What that session claimed counts for today (nothing is paid twice); tomorrow everything is ready again,
    // where it used to stay locked for the whole year.
    const tomorrow = now + D;
    expect(chestReady(s, tomorrow, data)).toBe(true);
    expect(calendarView(s, tomorrow, 1, data)!.ready).toBe(true);
    expect(stipendStatus(s, tomorrow, data).claimable).toBe(true);
    const m2 = s.buildings.find((b) => b.id === mint.id)!;
    expect(m2.upgrade === null || m2.upgrade.endsAt <= now + buildMs).toBe(true);
    expect(collectorAmount(m2, now + D, data)).toBeGreaterThan(0);
    expect(s.tasks.day).toBeLessThanOrEqual(localDayIndex(s, now, data));
    expect(s.lastSeenAt).toBe(now);
    expect(() => run(s, { type: 'openDailyChest', entropy: 3 }, tomorrow)).not.toThrow();
  });

  it('a village seen a few minutes ahead (clock drift) is left alone', () => {
    const { state, clock } = newGame();
    const s = { ...structuredClone(state), lastSeenAt: clock.now() + 60_000 };
    const before = JSON.stringify(s);
    expect(repairClockAhead(s, clock.now(), data)).toBe(0);
    expect(JSON.stringify(s)).toBe(before);
  });
});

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
