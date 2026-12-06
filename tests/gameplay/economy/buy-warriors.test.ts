/**
 * Warriors bought ready with Jade (`buyWarriors`, 2026-12-06): one price for the training time and whatever
 * Provisions are missing, storage paying first. It must cost exactly what the two older steps cost together
 * (a top-up, then Finish) so it opens no cheaper route from Jade to loot (docs/game-theory/TOP_UP.md).
 */
import { describe, expect, it } from 'vitest';
import { advance, applyCommand, buyWarriorsQuote, dismissPreview, topUpQuote, trainingSkipQuote, type Command } from '../../../src/gameplay/sim/village';
import { housingCapacity, trainSecondsFor } from '../../../src/gameplay/sim/army';
import { armyBuy, armyView, trainRow } from '../../../src/gameplay/sim/armyView';
import { topUpCost, trainingSkipCost } from '../../../src/gameplay/sim/economy';
import { PLAYER_COMMANDS } from '../../../src/gameplay/sim/serverEconomy';
import { validateVillage } from '../../../src/gameplay/sim/save';
import { data, must, newGame } from '../sim/helpers';

const SHINOBI = 'hedgehog_roller';
const ADEPT = 'frog_lobber';

function armyVillage(dew: number, moonstones = 5000) {
  const g = newGame({ acorns: 1500, dew: 1500, moonstones });
  let s = must(g.state, { type: 'place', buildingType: 'burrow_barracks', x: 2, y: 2 }, g.clock.now());
  s = must(s, { type: 'place', buildingType: 'army_camp', x: 6, y: 2 }, g.clock.now());
  g.clock.advanceSeconds(3600);
  s = advance(s, g.clock.now(), data).state;
  // A level 2 Dojo, so a second kind (Kunai Adept) is unlocked.
  s = { ...s, buildings: s.buildings.map((b) => (b.type === 'burrow_barracks' ? { ...b, level: 2 } : b)), resources: { ...s.resources, dew, moonstones } };
  return { state: s, now: g.clock.now() };
}
const buy = (army: Record<string, number>): Command => ({ type: 'buyWarriors', army });
const unit = (troop: string) => data.troops[troop].levels[0].cost.dew!;

describe('buyWarriors', () => {
  it('delivers the warriors ready at once: nothing queued, counted as trained', () => {
    const { state, now } = armyVillage(1e4);
    const s = must(state, buy({ [SHINOBI]: 5 }), now);
    expect(s.army[SHINOBI]).toBe(5);
    expect(s.training).toHaveLength(0);
    expect(s.stats.troopsTrained).toBe(state.stats.troopsTrained + 5);
    expect(validateVillage(s, data)).toEqual([]);
  });

  it('with Provisions in storage, Jade pays only the training time (the Finish price)', () => {
    const { state, now } = armyVillage(1e4);
    const q = buyWarriorsQuote(state, { [SHINOBI]: 5 }, now, data);
    if (!q.ok) throw new Error(q.message);
    expect(q.missing).toEqual({});
    expect(q.fromStorage).toEqual({ dew: 5 * unit(SHINOBI) });
    expect(q.seconds).toBe(5 * trainSecondsFor(state, SHINOBI, data));
    expect(q.moonstones).toBe(trainingSkipCost(q.seconds, 1, data));
    const s = must(state, buy({ [SHINOBI]: 5 }), now);
    expect(s.resources.dew).toBe(1e4 - 5 * unit(SHINOBI));
    expect(state.resources.moonstones - s.resources.moonstones).toBe(q.moonstones);
  });

  it('short of Provisions, storage pays first and Jade buys only the rest at the top-up price', () => {
    const have = 2 * unit(SHINOBI) + 5;
    const { state, now } = armyVillage(have);
    const q = buyWarriorsQuote(state, { [SHINOBI]: 5 }, now, data);
    if (!q.ok) throw new Error(q.message);
    const missing = { dew: 5 * unit(SHINOBI) - have };
    expect(q.missing).toEqual(missing);
    expect(q.fromStorage).toEqual({ dew: have });
    expect(q.moonstones).toBe(topUpCost(missing, data, 1) + trainingSkipCost(q.seconds, 1, data));
    const s = must(state, buy({ [SHINOBI]: 5 }), now);
    expect(s.resources.dew).toBe(0);
    expect(s.army[SHINOBI]).toBe(5);
  });

  it('costs exactly a top-up and then Finish on an empty queue: no cheaper route from Jade to an army', () => {
    const { state, now } = armyVillage(30);
    const q = buyWarriorsQuote(state, { [SHINOBI]: 5 }, now, data);
    if (!q.ok) throw new Error(q.message);
    const top = topUpQuote(state, { type: 'train', troop: SHINOBI, count: 5 }, now, data)!;
    const queued = must(state, { type: 'topUp', then: { type: 'train', troop: SHINOBI, count: 5 } }, now);
    const finish = trainingSkipQuote(queued, now, data)!;
    expect(q.moonstones).toBe(top.moonstones + finish.moonstones);
  });

  it('several kinds share one price, and one big purchase is never dearer than the same warriors bought apart', () => {
    const { state, now } = armyVillage(0);
    const both = buyWarriorsQuote(state, { [SHINOBI]: 6, [ADEPT]: 4 }, now, data);
    const a = buyWarriorsQuote(state, { [SHINOBI]: 6 }, now, data);
    const b = buyWarriorsQuote(state, { [ADEPT]: 4 }, now, data);
    if (!both.ok || !a.ok || !b.ok) throw new Error('quote');
    expect(both.count).toBe(10);
    expect(both.cost).toEqual({ dew: 6 * unit(SHINOBI) + 4 * unit(ADEPT) });
    expect(both.moonstones).toBeLessThanOrEqual(a.moonstones + b.moonstones);
    const s = must(state, buy({ [SHINOBI]: 6, [ADEPT]: 4 }), now);
    expect(s.army).toEqual({ [SHINOBI]: 6, [ADEPT]: 4 });
    expect(state.resources.moonstones - s.resources.moonstones).toBe(both.moonstones);
  });

  it('a dismiss gives back only what storage paid, never the Jade-bought share (CU-3)', () => {
    const { state, now } = armyVillage(0);
    const s = must(state, buy({ [SHINOBI]: 5 }), now);
    expect(dismissPreview(s, SHINOBI, 5, data).refund).toEqual({});
    const half = armyVillage(1e4);
    const paid = must(half.state, buy({ [SHINOBI]: 4 }), half.now);
    expect(dismissPreview(paid, SHINOBI, 4, data).refund.dew).toBeGreaterThan(0);
    expect(dismissPreview(paid, SHINOBI, 4, data).refund.dew).toBeLessThan(4 * unit(SHINOBI));
  });

  it('sells only warriors who fit in the camps now, and keeps the army with its queue inside the limit', () => {
    const { state, now } = armyVillage(1e6);
    const cap = housingCapacity(state, data);
    const tooMany = applyCommand(state, buy({ [SHINOBI]: cap + 1 }), now, data);
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.code).toBe('ARMY_FULL');
    const full = must(state, buy({ [SHINOBI]: cap }), now);
    expect(applyCommand(full, buy({ [SHINOBI]: 1 }), now, data).ok).toBe(false);
    // A full queue for the next army plus a full camp is the limit: nothing more is sold.
    const queued = must(state, { type: 'train', troop: SHINOBI, count: cap }, now);
    const ahead = must(queued, { type: 'train', troop: SHINOBI, count: cap }, now);
    expect(applyCommand(ahead, buy({ [SHINOBI]: 1 }), now, data).ok).toBe(false);
    // With one army in training, a bought one takes the camps and the queue becomes the next army.
    const s = must(queued, buy({ [SHINOBI]: cap }), now);
    expect(s.army[SHINOBI]).toBe(cap);
    expect(s.training).toHaveLength(cap);
    expect(validateVillage(s, data)).toEqual([]);
  });

  it('refuses locked or unknown warriors, forged counts, a debt, and too little Jade, changing nothing', () => {
    const { state, now } = armyVillage(1e4);
    const locked = Object.keys(data.troops).find((t) => (data.troops[t].unlockKeep ?? 1) > 3)!;
    for (const army of [{ [locked]: 1 }, { nobody: 1 }, { constructor: 1 }, { [SHINOBI]: -2 }, { [SHINOBI]: 1.5 }, {}]) {
      expect(applyCommand(state, buy(army as Record<string, number>), now, data).ok, JSON.stringify(army)).toBe(false);
    }
    expect(applyCommand(state, { type: 'buyWarriors' } as unknown as Command, now, data).ok).toBe(false);
    // XPL-04: Jade never buys a refund's debt.
    const debt = { ...state, resources: { ...state.resources, dew: -50 } };
    expect(applyCommand(debt, buy({ [SHINOBI]: 1 }), now, data).ok).toBe(false);
    const poor = armyVillage(0, 0);
    const r = applyCommand(poor.state, buy({ [SHINOBI]: 5 }), poor.now, data);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('NOT_ENOUGH_MOONSTONES');
  });

  it('reports the Jade as its two parts, so spends stay comparable with top-ups and Finish', () => {
    const { state, now } = armyVillage(0);
    const r = applyCommand(state, buy({ [SHINOBI]: 5 }), now, data);
    if (!r.ok) throw new Error(r.message);
    const top = r.events.find((e) => e.kind === 'top_up');
    const skip = r.events.find((e) => e.kind === 'skip_used');
    const bought = r.events.find((e) => e.kind === 'warriors_bought');
    if (top?.kind !== 'top_up' || skip?.kind !== 'skip_used' || bought?.kind !== 'warriors_bought') throw new Error('events');
    expect(top.moonstones + skip.moonstones).toBe(bought.moonstones);
    expect(r.state.stats.moonstonesSpent - state.stats.moonstonesSpent).toBe(bought.moonstones);
  });

  it('is a command a server-held village replays', () => {
    expect(PLAYER_COMMANDS.has('buyWarriors')).toBe(true);
  });
});

describe('the Army panel offers', () => {
  it('+1, +5, +10 and as many as fit for every unlocked warrior, with or without Provisions', () => {
    for (const dew of [0, 1e6]) {
      const { state, now } = armyVillage(dew);
      const view = armyView(state, now, data);
      const row = trainRow(view, SHINOBI, now, data);
      const cap = housingCapacity(state, data);
      expect(row.buys.map((b) => b.count)).toEqual([...[1, 5, 10].filter((n) => n < cap), cap]);
      for (const b of row.buys) expect(b.moonstones).toBeGreaterThan(0);
      for (let i = 1; i < row.buys.length; i++) expect(row.buys[i].moonstones).toBeGreaterThanOrEqual(row.buys[i - 1].moonstones);
    }
  });

  it('nothing for a locked warrior or full camps', () => {
    const { state, now } = armyVillage(1e6);
    const locked = Object.keys(data.troops).find((t) => (data.troops[t].unlockKeep ?? 1) > 3)!;
    expect(trainRow(armyView(state, now, data), locked, now, data).buys).toEqual([]);
    const full = must(state, buy({ [SHINOBI]: housingCapacity(state, data) }), now);
    expect(trainRow(armyView(full, now, data), SHINOBI, now, data).buys).toEqual([]);
  });

  it('a whole army for one price: what is missing beside the ready and training warriors, as far as it fits', () => {
    const { state, now } = armyVillage(0);
    const cap = housingCapacity(state, data);
    const target = { [SHINOBI]: cap - 4, [ADEPT]: 4 };
    const q = armyBuy(armyView(state, now, data), target, now, data)!;
    expect(q.army).toEqual(target);
    const s = must(state, buy(q.army), now);
    expect(s.army).toEqual(target);
    expect(armyBuy(armyView(s, now, data), target, now, data)).toBeNull();
    // Partly there already: only the rest is priced; a locked kind is left out.
    const some = must(state, buy({ [SHINOBI]: 3 }), now);
    const locked = Object.keys(data.troops).find((t) => (data.troops[t].unlockKeep ?? 1) > 3)!;
    const rest = armyBuy(armyView(some, now, data), { ...target, [locked]: 2 }, now, data)!;
    expect(rest.army).toEqual({ [SHINOBI]: cap - 7, [ADEPT]: 4 });
    // An army bigger than the camps is trimmed to what fits, in order.
    const big = armyBuy(armyView(state, now, data), { [SHINOBI]: cap + 50 }, now, data)!;
    expect(big.army).toEqual({ [SHINOBI]: cap });
  });
});
