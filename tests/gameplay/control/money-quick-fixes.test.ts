/**
 * Money audit 2026-12-08, Phase 2 quick fixes (docs/audit/money-2026-12-08/PROPOSED_CHANGES.md section 4):
 * C-02 (M-14) no offer where nothing can be bought, C-03 (M-13) the Keep Celebration after an offline or Jade-skipped
 * Keep, C-04 (M-15) War Supplies marks its week only when shown, C-05 (M-27) every failed store attempt releases its
 * intent, C-06 (M-29) a paid receipt refused for good is told once, kept for support and not retried at every start.
 */
import { describe, expect, it } from 'vitest';
import { Analytics, MemoryEventStore } from '../../../src/backend/analytics/events';
import { MockPaymentProvider, type PaymentProvider, type PaymentResult, type PurchaseVerifier, type StoreReceipt } from '../../../src/backend/payments/provider';
import { MemorySaveStore } from '../../../src/backend/persist/saveStore';
import { ServerError } from '../../../src/backend/net/ports';
import { GameController, type RefusedReceipt } from '../../../src/gameplay/control/controller';
import { FakeClock } from '../../../src/gameplay/sim/clock';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { raidPhase } from '../../../src/gameplay/sim/social/groveRaid';
import type { VillageState } from '../../../src/gameplay/sim/types';

const HOUR = 3_600_000;
const KEEP = 'elder_toadstool';

function deps(clock: FakeClock, payments: PaymentProvider, store = new MemorySaveStore()) {
  return { clock, store, analytics: new Analytics(new MemoryEventStore(), clock, 't'), data, payments };
}

/** An adult, day-old village that has seen the Starter Pack (the Keep Celebration waits for it). */
function adultish(s: VillageState, now: number): VillageState {
  return {
    ...s,
    createdAt: now - 48 * HOUR,
    profile: { ...s.profile, under18: false, ageBand: 'adult' },
    offers: { ...s.offers, lastShown: { ...s.offers.lastShown, starter_pack: now - 100 * HOUR } },
    resources: { ...s.resources, acorns: 2_000_000, dew: 2_000_000, moonstones: 50_000 },
    buildings: s.buildings.filter((b) => data.buildings[b.type].category !== 'obstacle').map((b) => (b.type === KEEP ? { ...b, level: 4 } : b)),
  };
}

class NoStore implements PaymentProvider {
  readonly name = 'none';
  available(): boolean {
    return false;
  }
  async purchase(): Promise<PaymentResult> {
    return { ok: false, reason: 'unavailable', message: 'no store' };
  }
}

describe('C-02: no offer where nothing can be bought', () => {
  it('an unavailable store: a long wait starts and the Starter Pack is not spent', async () => {
    const clock = new FakeClock();
    const { controller: c } = await GameController.start(deps(clock, new NoStore()));
    const s = adultish(c.state, c.now());
    await c.replace({ ...s, offers: { active: [], lastShown: {}, bought: [] } });
    const shown: string[] = [];
    c.onOffer((r) => shown.push(r.id));
    const keep = c.state.buildings.find((b) => b.type === KEEP)!;
    expect(c.dispatch({ type: 'upgrade', id: keep.id }).ok).toBe(true);
    expect(shown).toEqual([]);
    expect(c.state.offers.lastShown).toEqual({});
    expect(c.state.flags.longWaitSeen).toBeFalsy();
  });
});

describe('C-03: the Keep Celebration when the Keep is really reached', () => {
  it('a Keep that finished while the game was closed raises it at the first tick, once', async () => {
    const clock = new FakeClock();
    const store = new MemorySaveStore();
    const first = (await GameController.start(deps(clock, new MockPaymentProvider(() => clock.now()), store))).controller;
    await first.replace(adultish(first.state, first.now()));
    const keep = first.state.buildings.find((b) => b.type === KEEP)!;
    expect(first.dispatch({ type: 'upgrade', id: keep.id }).ok).toBe(true);
    await first.persist();
    clock.advanceHours(24 * 8);
    const { controller: c } = await GameController.start(deps(clock, new MockPaymentProvider(() => clock.now()), store));
    expect(c.state.buildings.find((b) => b.type === KEEP)!.level).toBe(5);
    const shown: string[] = [];
    c.onOffer((r) => shown.push(r.id));
    c.tick();
    c.tick();
    expect(shown).toEqual(['keep_pack']);
  });

  it('a Keep finished with Jade raises it too, and only once per session', async () => {
    const clock = new FakeClock();
    const { controller: c } = await GameController.start(deps(clock, new MockPaymentProvider(() => clock.now())));
    await c.replace(adultish(c.state, c.now()));
    const shown: string[] = [];
    c.onOffer((r) => shown.push(r.id));
    const keep = c.state.buildings.find((b) => b.type === KEEP)!;
    expect(c.dispatch({ type: 'upgrade', id: keep.id }).ok).toBe(true);
    expect(c.dispatch({ type: 'skip', id: keep.id }).ok).toBe(true);
    expect(c.state.buildings.find((b) => b.type === KEEP)!.level).toBe(5);
    expect(shown).toEqual(['keep_pack']);
    expect(c.dispatch({ type: 'upgrade', id: keep.id }).ok).toBe(true);
    expect(c.dispatch({ type: 'skip', id: keep.id }).ok).toBe(true);
    expect(shown).toEqual(['keep_pack']);
  });
});

describe('C-04: War Supplies marks the week only when shown', () => {
  it('refused once (no age yet), shown on the next eligible tick', async () => {
    const clock = new FakeClock();
    const { controller: c } = await GameController.start(deps(clock, new MockPaymentProvider(() => clock.now())));
    // An hour before the next Alliance War starts.
    const p = raidPhase(c.now(), data);
    clock.set((p.phase === 'live' ? raidPhase(p.end, data).nextStart : p.nextStart) - HOUR);
    const now = c.now();
    const s = adultish(c.state, now);
    await c.replace({ ...s, profile: { ...s.profile, under18: null, ageBand: undefined }, grove: { ...s.grove, joined: true, processedAt: now } });
    const shown: string[] = [];
    c.onOffer((r) => shown.push(r.id));
    const before = c.state.grove.prepOfferWeek;
    c.tick();
    expect(shown).toEqual([]);
    expect(c.state.grove.prepOfferWeek).toBe(before);
    c.dispatch({ type: 'setProfile', under18: false, ageBand: 'adult' });
    clock.advance(61_000);
    c.tick();
    expect(shown).toEqual(['war_prep_pack']);
    const q = raidPhase(c.now(), data);
    expect(c.state.grove.prepOfferWeek).toBe(q.phase === 'upcoming' ? q.week : q.week + 1);
    expect(c.state.grove.prepOfferWeek).not.toBe(before);
  });
});

/** A store with receipts, and a server verifier the test drives. */
function storeWith(result: PaymentResult, unfinished: StoreReceipt[] = []) {
  const finished: string[] = [];
  const payments: PaymentProvider = {
    name: 'test',
    store: 'apple',
    available: () => true,
    purchase: async () => result,
    finish: async (r) => void finished.push(r.storeTransactionId),
    unfinished: async () => unfinished,
  };
  return { payments, finished };
}

function verifier(redeem: PurchaseVerifier['redeem']) {
  const released: [string, string][] = [];
  let redeemed = 0;
  const v: PurchaseVerifier = {
    intent: async (_s, productId) => ({ accountToken: `tok-${productId}`, storeProductId: productId }),
    redeem: async (r) => {
      redeemed++;
      return redeem(r);
    },
    history: async () => [],
    release: async (token, outcome) => void released.push([token, outcome]),
  };
  return { v, released, redeemed: () => redeemed };
}

describe('C-05: every failed store attempt releases its intent', () => {
  for (const [reason, outcome] of [['failed', 'failed'], ['unavailable', 'failed'], ['cancelled', 'cancelled'], ['pending', 'pending']] as const) {
    it(`a store answer of ${reason} releases the intent as ${outcome}`, async () => {
      const clock = new FakeClock();
      const { payments } = storeWith({ ok: false, reason, message: 'x' });
      const { controller: c } = await GameController.start(deps(clock, payments));
      const ver = verifier(async () => {
        throw new Error('not reached');
      });
      c.purchaseVerifier = () => ver.v;
      c.dispatch({ type: 'setProfile', under18: false, ageBand: 'adult' });
      const r = await c.purchase('moonstones_0');
      expect(r.ok).toBe(false);
      expect(ver.released).toEqual([['tok-moonstones_0', outcome]]);
    });
  }
});

describe('C-06: a paid receipt the server refuses for good', () => {
  const receipt = (id: string): StoreReceipt => ({ store: 'apple', storeProductId: data.store.storeProductIds?.moonstones_0 ?? 'moonstones_0', receipt: `jws-${id}`, storeTransactionId: id });
  const refusals: [string, ServerError][] = [
    ['over the under-18 cap', new ServerError(403, 'purchase_refused', 'That would go over the monthly spending limit.')],
    ['a one-time product already owned', new ServerError(409, 'conflict', 'You already own this.')],
    ["another player's receipt", new ServerError(409, 'conflict', 'This purchase belongs to another player.')],
    ['a forged or unknown receipt', new ServerError(400, 'bad_request', 'This receipt could not be verified.')],
  ];
  for (const [what, err] of refusals) {
    it(`${what} (${err.code}): told once, recorded, not retried at the next start; Restore tries again`, async () => {
      const clock = new FakeClock();
      const r1 = receipt(`t-${err.code}-${err.status}`);
      const { payments, finished } = storeWith({ ok: false, reason: 'failed', message: 'x' }, [r1]);
      const { controller: c } = await GameController.start(deps(clock, payments));
      const ver = verifier(async () => {
        throw err;
      });
      c.purchaseVerifier = () => ver.v;
      const told: RefusedReceipt[] = [];
      c.onPurchaseRefused((r) => told.push(r));
      expect(await c.deliverUnfinishedReport()).toEqual({ delivered: 0, left: 0 });
      expect(told).toHaveLength(1);
      expect(told[0]).toMatchObject({ reference: `apple:${r1.storeTransactionId}`, code: err.code, message: err.message });
      expect(c.refusedReceipts.list().map((x) => x.reference)).toEqual([`apple:${r1.storeTransactionId}`]);
      // The next start (or reconnection) does not send it again, and nothing is told twice.
      await c.deliverUnfinishedReport();
      expect(ver.redeemed()).toBe(1);
      expect(told).toHaveLength(1);
      // The player's own Restore purchases tries again (support may have fixed it); still told only once.
      await c.restorePurchases();
      expect(ver.redeemed()).toBe(2);
      expect(told).toHaveLength(1);
      expect(finished).toEqual([]);
    });
  }

  it('a network failure is not a refusal: it stays waiting and is retried', async () => {
    const clock = new FakeClock();
    const { payments } = storeWith({ ok: false, reason: 'failed', message: 'x' }, [receipt('net-1')]);
    const { controller: c } = await GameController.start(deps(clock, payments));
    const ver = verifier(async () => {
      throw new ServerError(0, 'network', 'offline');
    });
    c.purchaseVerifier = () => ver.v;
    expect(await c.deliverUnfinishedReport()).toEqual({ delivered: 0, left: 1 });
    expect(await c.deliverUnfinishedReport()).toEqual({ delivered: 0, left: 1 });
    expect(ver.redeemed()).toBe(2);
    expect(c.refusedReceipts.list()).toEqual([]);
  });

  it('a purchase refused at redeem returns the refusal for the confirm step to show', async () => {
    const clock = new FakeClock();
    const { payments } = storeWith({ ok: true, transactionId: 'x', receipt: receipt('buy-1') });
    const { controller: c } = await GameController.start(deps(clock, payments));
    const ver = verifier(async () => {
      throw new ServerError(403, 'purchase_refused', 'Over the limit.');
    });
    c.purchaseVerifier = () => ver.v;
    c.dispatch({ type: 'setProfile', under18: false, ageBand: 'adult' });
    const r = await c.purchase('moonstones_0');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.refused?.reference).toBe('apple:buy-1');
  });
});
