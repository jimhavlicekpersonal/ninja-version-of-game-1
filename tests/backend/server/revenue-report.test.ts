/** Money audit M-32 (G-01): retention and revenue from every account, without the opt-in statistics sample. */
import { describe, expect, it } from 'vitest';
import { world } from './harness';

const DAY = 86_400_000;

describe('revenue report (G-01)', () => {
  it('counts accounts by creation day, rolling retention, payers within 7 days and revenue per market', async () => {
    const w = world({ start: Date.UTC(2026, 3, 1, 12) });
    const ann = await w.player('Ann');
    const ben = await w.player('Ben');
    await w.player('Cat');
    // Ann comes back 8 days later; Ben paid on day 2 (a Production purchase from Japan); Cat never returns.
    await w.repo.updatePlayer(ann.id, { lastSeenAt: w.now() + 8 * DAY });
    await w.repo.addPurchase({ store: 'apple', transactionId: 'T1', playerId: ben.id, productId: 'moonstones_3', cents: 699, at: w.now() + 2 * DAY, environment: 'Production', status: 'credited', refundedAt: null, ref: 'T1', heldOnServer: false, storefront: 'JPN', currency: 'JPY', priceMicros: null, device: null });
    await w.repo.addPurchase({ store: 'apple', transactionId: 'T2', playerId: ben.id, productId: 'moonstones_3', cents: 699, at: w.now() + 2 * DAY, environment: 'Sandbox', status: 'credited', refundedAt: null, ref: 'T2', heldOnServer: false, storefront: 'JPN', currency: 'JPY', priceMicros: null, device: null });
    w.advance(10 * DAY);
    const r = await w.core.revenueReport(30);
    const day = r.cohorts.find((c) => c.date === '2026-04-01')!;
    expect(day).toMatchObject({ accounts: 3, d1: 0.333, d7: 0.333, d30: null, payerShare7: 0.333, revenue7Usd: 6.99, revenuePerAccount7Usd: 2.33 });
    expect(r.markets).toEqual([{ store: 'apple', storefront: 'JPN', purchases: 1, payers: 1, usd: 6.99 }]);
    expect(r.totalUsd).toBe(6.99);
    expect(JSON.stringify(r)).not.toContain(ben.id);
  });
});
