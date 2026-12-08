/**
 * Owner decision D-B: the web checkout provider (src/backend/payments/web.ts). It buys only with the server's
 * intent, remembers each opened checkout so a closed page is still delivered, and drops unpaid ones.
 */
import { describe, expect, it } from 'vitest';
import { PENDING_FORGET_MS, WebCheckoutPaymentProvider, type CheckoutEnd, type WebCheckoutServer } from '../../src/backend/payments/web';

function kv() {
  const m = new Map<string, string>();
  return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string | null) => void (v === null ? m.delete(k) : m.set(k, v)) };
}

function server(status: Record<string, 'paid' | 'open' | 'closed'>): WebCheckoutServer & { opened: string[] } {
  let n = 0;
  const opened: string[] = [];
  return {
    opened,
    open: async (accountToken) => {
      opened.push(accountToken);
      return { transactionId: `txn_test${++n}`, provider: 'paddle', clientToken: 't', environment: 'sandbox' };
    },
    status: async (id) => status[id] ?? 'open',
    prices: async () => ({ country: 'IN', usd: { jade_hoard: 34.99 } }),
  };
}

describe('web checkout provider', () => {
  it('is unavailable without the server, and never opens a checkout without an intent', async () => {
    let s: WebCheckoutServer | null = null;
    const p = new WebCheckoutPaymentProvider(() => s, async () => 'completed', kv());
    expect(p.available()).toBe(false);
    expect(await p.purchase({ productId: 'moonstones_6', name: 'Hoard', usd: 69.99, storeProductId: 'jade_hoard' })).toMatchObject({ ok: false, reason: 'unavailable' });
    s = server({});
    expect(p.available()).toBe(true);
    expect(await p.purchase({ productId: 'moonstones_6', name: 'Hoard', usd: 69.99, storeProductId: 'jade_hoard' })).toMatchObject({ ok: false, reason: 'unavailable' });
  });

  it('a completed checkout gives a web receipt; a closed page that was paid is delivered at the next start', async () => {
    const st: Record<string, 'paid' | 'open' | 'closed'> = {};
    const s = server(st);
    const store = kv();
    let end: CheckoutEnd = 'completed';
    const p = new WebCheckoutPaymentProvider(() => s, async () => end, store);
    const r = await p.purchase({ productId: 'moonstones_6', name: 'Hoard', usd: 69.99, storeProductId: 'jade_hoard', accountToken: 'tok-1' });
    expect(r).toEqual({ ok: true, transactionId: 'txn_test1', receipt: { store: 'web', storeProductId: 'jade_hoard', receipt: 'txn_test1', storeTransactionId: 'txn_test1' } });
    if (r.ok && r.receipt) await p.finish!(r.receipt);
    expect(await p.unfinished!()).toEqual([]);
    // The page is closed mid-payment: cancelled for now, then the server says it was paid.
    end = 'closed';
    expect(await p.purchase({ productId: 'moonstones_6', name: 'Hoard', usd: 69.99, storeProductId: 'jade_hoard', accountToken: 'tok-2' })).toMatchObject({ ok: false, reason: 'cancelled' });
    st.txn_test2 = 'paid';
    expect(await p.unfinished!()).toEqual([{ store: 'web', storeProductId: 'jade_hoard', receipt: 'txn_test2', storeTransactionId: 'txn_test2' }]);
  });

  it('forgets a checkout the server closed or that stayed unpaid too long', async () => {
    const st: Record<string, 'paid' | 'open' | 'closed'> = {};
    const s = server(st);
    let t = 0;
    const p = new WebCheckoutPaymentProvider(() => s, async () => 'closed', kv(), () => t);
    await p.purchase({ productId: 'a', name: 'a', usd: 1, storeProductId: 'jade_pinch', accountToken: 'x' });
    await p.purchase({ productId: 'a', name: 'a', usd: 1, storeProductId: 'jade_pinch', accountToken: 'y' });
    st.txn_test1 = 'closed';
    expect(await p.unfinished!()).toEqual([]);
    t = PENDING_FORGET_MS + 1;
    expect(await p.unfinished!()).toEqual([]);
    st.txn_test2 = 'paid';
    expect(await p.unfinished!()).toEqual([]); // forgotten after a week unpaid
  });

  it('shows the web checkout price for the player country', async () => {
    const p = new WebCheckoutPaymentProvider(() => server({}), async () => 'completed', kv(), () => 0, () => 'en-US');
    expect(await p.prices!(['jade_hoard', 'jade_pinch'])).toEqual({ jade_hoard: { formatted: '$34.99', currency: 'USD', micros: 34_990_000 } });
  });
});
