/**
 * Owner decision D-B (2026-12-08): the web build is a full paid game. Web purchases go through Paddle Billing
 * (a merchant of record) and the server checks each one with Paddle before it is credited, as it does for the
 * App Store and Google Play: intent and age cap first, a server-made checkout, redeem once when paid, the
 * notification credits a checkout whose page was closed, and refunds take it back.
 */
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PaddleVerifier } from '../../../server/payments/paddle';
import type { Fetch } from '../../../server/payments/google';
import { paymentsFromEnv, DEFAULT_SANDBOX_CREDIT_CAP_USD } from '../../../server/config';
import { tierOf, tierPrice, WEB_FLOOR_USD } from '../../../src/backend/payments/regionalPrices';
import { world } from './harness';

const SECRET = 'pdl_ntfset_test_secret';

/** A fake Paddle API: transactions the server creates, and a way for the test to mark one paid. */
function fakePaddle(now: () => number) {
  const txns = new Map<string, Record<string, unknown>>();
  let n = 0;
  const created: Record<string, unknown>[] = [];
  const fetch: Fetch = async (url, init) => {
    const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
    if (!init?.headers?.authorization?.startsWith('Bearer ')) return ok({ error: 'unauthorized' }, 401);
    if (url.endsWith('/transactions') && init.method === 'POST') {
      const body = JSON.parse(init.body ?? '{}') as { custom_data: Record<string, unknown>; items: Record<string, unknown>[] };
      created.push(body);
      const id = `txn_test${String(++n).padStart(8, '0')}`;
      const t = { id, status: 'ready', custom_data: body.custom_data, items: [{ quantity: 1 }], currency_code: 'USD', details: { totals: { grand_total: (body.items[0]!.price as { unit_price: { amount: string } }).unit_price.amount } } };
      txns.set(id, t);
      return ok({ data: t });
    }
    const m = /\/transactions\/([^/?]+)$/.exec(url);
    if (m) {
      const t = txns.get(m[1]!);
      return t ? ok({ data: t }) : ok({ error: 'not found' }, 404);
    }
    return ok({}, 404);
  };
  const verifier = new PaddleVerifier({ apiKey: 'pdl_test_key', clientToken: 'test_client_token', webhookSecret: SECRET, environment: 'production', fetch, now });
  return {
    verifier,
    created,
    pay: (id: string, extra: Record<string, unknown> = {}) => Object.assign(txns.get(id)!, { status: 'completed', ...extra }),
    get: (id: string) => txns.get(id)!,
  };
}

function signed(body: unknown, at: number, secret = SECRET): { sig: string; raw: string } {
  const raw = JSON.stringify(body);
  const ts = Math.floor(at / 1000);
  return { raw, sig: `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${raw}`).digest('hex')}` };
}

function setup() {
  let clock = () => 0;
  const paddle = fakePaddle(() => clock());
  const w = world({ shared: { payments: { apple: null, google: null, web: paddle.verifier } } });
  clock = w.now;
  return { w, paddle };
}

describe('web purchases (owner decision D-B)', () => {
  it('lists purchases-web, opens a server-made checkout for an intent, and credits it once when paid', async () => {
    const { w, paddle } = setup();
    const ann = await w.player('Ann');
    expect((await ann.hello()).features).toContain('purchases-web');
    const intent = await ann.purchaseIntent({ store: 'web', productId: 'moonstones_2', under18: false });
    const checkout = await ann.webCheckout({ accountToken: intent.accountToken });
    expect(checkout).toMatchObject({ provider: 'paddle', clientToken: 'test_client_token', environment: 'production' });
    // The server, not the game, wrote the price and the intent into the transaction.
    expect(paddle.created[0]).toMatchObject({ custom_data: { accountToken: intent.accountToken, storeProductId: 'jade_bag', playerId: ann.id } });
    expect(await ann.webCheckoutStatus(checkout.transactionId)).toEqual({ status: 'open' });
    // Not paid yet: refused, nothing credited.
    await expect(ann.redeem({ store: 'web', storeProductId: 'jade_bag', receipt: checkout.transactionId })).rejects.toMatchObject({ code: 'bad_request' });
    paddle.pay(checkout.transactionId);
    expect(await ann.webCheckoutStatus(checkout.transactionId)).toEqual({ status: 'paid' });
    const r = await ann.redeem({ store: 'web', storeProductId: 'jade_bag', receipt: checkout.transactionId });
    expect(r).toMatchObject({ transactionId: `web:${checkout.transactionId}`, productId: 'moonstones_2', usd: 3.49, already: false });
    expect((await ann.redeem({ store: 'web', storeProductId: 'jade_bag', receipt: checkout.transactionId })).already).toBe(true);
    // Another player cannot see, open or redeem it.
    const ben = await w.player('Ben');
    expect(await ben.webCheckoutStatus(checkout.transactionId)).toEqual({ status: 'closed' });
    await expect(ben.webCheckout({ accountToken: intent.accountToken })).rejects.toMatchObject({ code: 'bad_request' });
    await expect(ben.redeem({ store: 'web', storeProductId: 'jade_bag', receipt: checkout.transactionId })).rejects.toMatchObject({ code: 'conflict' });
  });

  it('keeps the under-18 cap: the intent is refused before any checkout exists', async () => {
    const { w, paddle } = setup();
    const kid = await w.player('Kid');
    await kid.purchaseIntent({ store: 'web', productId: 'moonstones_5', under18: true });
    await expect(kid.purchaseIntent({ store: 'web', productId: 'moonstones_5', under18: true })).rejects.toMatchObject({ code: 'purchase_refused' });
    expect(paddle.created).toHaveLength(0);
  });

  it('a signed notification credits a paid checkout whose page was closed; a bad signature or stale one is refused', async () => {
    const { w, paddle } = setup();
    const ann = await w.player('Ann');
    await ann.startVillage();
    const intent = await ann.purchaseIntent({ store: 'web', productId: 'moonstones_3', under18: false });
    const { transactionId } = await ann.webCheckout({ accountToken: intent.accountToken });
    paddle.pay(transactionId);
    const event = { event_id: 'evt_1', event_type: 'transaction.completed', data: paddle.get(transactionId) };
    const bad = signed(event, w.now(), 'wrong-secret');
    await expect(w.core.paddleNotification(bad.sig, bad.raw)).rejects.toMatchObject({ status: 401 });
    const stale = signed(event, w.now() - 3_600_000);
    await expect(w.core.paddleNotification(stale.sig, stale.raw)).rejects.toMatchObject({ status: 401 });
    const good = signed(event, w.now());
    await w.core.paddleNotification(good.sig, good.raw);
    await w.core.paddleNotification(good.sig, good.raw); // a repeated delivery changes nothing
    const history = (await ann.purchaseHistory()).purchases;
    expect(history).toEqual([expect.objectContaining({ transactionId: `web:${transactionId}`, store: 'web', productId: 'moonstones_3', status: 'credited' })]);
    // The server-held village has it; the game's later redeem is a repeat.
    expect((await ann.redeem({ store: 'web', storeProductId: 'jade_box', receipt: transactionId })).already).toBe(true);
    // An approved refund takes it back.
    const refund = signed({ event_id: 'evt_2', event_type: 'adjustment.updated', data: { action: 'refund', status: 'approved', transaction_id: transactionId, updated_at: new Date(w.now()).toISOString() } }, w.now());
    await w.core.paddleNotification(refund.sig, refund.raw);
    expect((await ann.purchaseHistory()).purchases[0]).toMatchObject({ status: 'refunded' });
  });

  it('prices: regional tiers lower the price in lower-income countries, never below the web floor or above the catalog', () => {
    const { w } = setup();
    expect(tierOf('US')).toBe('A');
    expect(tierOf('br')).toBe('B');
    expect(tierOf('IN')).toBe('C');
    expect(tierOf('ET')).toBe('D');
    expect(tierOf(null)).toBe('A');
    expect(tierPrice(69.99, 'A', WEB_FLOOR_USD)).toBe(69.99);
    expect(tierPrice(69.99, 'C', WEB_FLOOR_USD)).toBe(34.99);
    expect(tierPrice(0.99, 'D', WEB_FLOOR_USD)).toBe(0.99);
    expect(tierPrice(0.99, 'D', 0.29)).toBe(0.29);
    const us = w.core.webPrices('US').usd;
    const india = w.core.webPrices('IN').usd;
    expect(us.jade_hoard).toBe(69.99);
    expect(india.jade_hoard).toBeLessThan(us.jade_hoard!);
    for (const [id, v] of Object.entries(india)) {
      expect(v).toBeGreaterThanOrEqual(Math.min(WEB_FLOOR_USD, us[id]!));
      expect(v).toBeLessThanOrEqual(us[id]!);
    }
    // The checkout carries the same overrides.
    const o = PaddleVerifier.overrides(69.99);
    expect(o.find((x) => x.country_codes.includes('IN'))?.unit_price.amount).toBe('3499');
  });

  it('configuration: all three Paddle keys or none; a half setup and a sandbox on production are reported (C-07); test credit covers one of each product (C-10)', () => {
    const f: Fetch = async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => '' });
    const full = paymentsFromEnv({ PADDLE_API_KEY: 'k', PADDLE_CLIENT_TOKEN: 'c', PADDLE_WEBHOOK_SECRET: 's' }, f, Date.now);
    expect(full.web).not.toBeNull();
    expect(full.problems).toEqual([]);
    const half = paymentsFromEnv({ PADDLE_API_KEY: 'k' }, f, Date.now);
    expect(half.web).toBeNull();
    expect(half.problems.join(' ')).toMatch(/PADDLE_CLIENT_TOKEN, PADDLE_WEBHOOK_SECRET missing/);
    expect(paymentsFromEnv({ GOOGLE_PLAY_PACKAGE: 'app' }, f, Date.now).problems.join(' ')).toMatch(/GOOGLE_SERVICE_ACCOUNT_JSON/);
    const prod = paymentsFromEnv({ DEPLOY_ENV: 'production', PADDLE_API_KEY: 'k', PADDLE_CLIENT_TOKEN: 'c', PADDLE_WEBHOOK_SECRET: 's', PADDLE_ENVIRONMENT: 'sandbox' }, f, Date.now);
    expect(prod.problems.join(' ')).toMatch(/sandbox on production/);
    expect(prod.testCreditCapUsd).toBe(DEFAULT_SANDBOX_CREDIT_CAP_USD);
  });
});
