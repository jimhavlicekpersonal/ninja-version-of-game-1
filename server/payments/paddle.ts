/**
 * Web purchases through Paddle Billing (owner decision D-B, 2026-12-08: the web build is a full paid game).
 *
 * Paddle is a merchant of record: it is the seller in every market, collects and remits sales tax and VAT, and
 * handles card schemes, local payment methods, refunds and chargebacks. The game never sees card details.
 *
 * 1. Checkout: after the purchase intent (`core/purchases.ts` `purchaseIntent`, the same age cap and checks as
 *    the stores), the server creates a Paddle transaction for that intent's product (`createTransaction`): one
 *    non-catalog item at the catalog price, a country override per regional tier (`regionalPrices.ts`), and the
 *    intent's token and product in `custom_data`. Only the server can create it (the API key never leaves the
 *    server), so `custom_data` is the server's word. The game opens Paddle's checkout for that transaction id.
 * 2. Redeem: the game sends the transaction id as its receipt. The server reads the transaction from Paddle's
 *    API (`transaction`) and credits it once, like an App Store or Play receipt, only when Paddle says it is paid.
 * 3. Webhooks (`POST /v1/webhooks/paddle`, signed with HMAC-SHA256 over `ts:body`): `transaction.completed`
 *    credits a purchase whose page was closed before the game could redeem it; an approved refund or chargeback
 *    adjustment takes the purchase back (`revoke`).
 *
 * Configuration (server env): PADDLE_API_KEY, PADDLE_CLIENT_TOKEN (public, sent to the game for Paddle.js),
 * PADDLE_WEBHOOK_SECRET (the notification destination's secret key), PADDLE_ENVIRONMENT (`sandbox` |
 * `production`, default production), PADDLE_TAX_CATEGORY (default `standard`).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { tierOf, tierPrice, countriesByTier, WEB_FLOOR_USD, type PriceTier } from '../../src/backend/payments/regionalPrices';
import { PurchaseError } from './apple';
import type { Fetch } from './google';

export interface PaddleConfig {
  apiKey: string;
  clientToken: string;
  webhookSecret: string;
  environment: 'sandbox' | 'production';
  taxCategory?: string;
  fetch: Fetch;
  now: () => number;
}

/** A Paddle transaction as the server uses it. */
export interface PaddleTransaction {
  id: string;
  status: string;
  /** Paid: Paddle has the money (`paid`, or `completed` once its own processing finished). */
  paid: boolean;
  accountToken: string | null;
  storeProductId: string | null;
  playerId: string | null;
  /** ISO 4217 currency and the total the buyer paid (tax included), in micros of it. */
  currency: string | null;
  priceMicros: number | null;
  country: string | null;
  environment: 'Production' | 'Sandbox';
}

/** What a signed webhook said, reduced to what the server acts on. */
export type PaddleEvent =
  | { kind: 'paid'; eventId: string; transaction: PaddleTransaction }
  | { kind: 'refunded'; eventId: string; transactionId: string; at: number; why: 'refund' | 'chargeback' }
  | { kind: 'ignored'; eventId: string; type: string };

/** Currencies Paddle bills in whole units (no minor unit). */
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'HUF', 'TWD', 'UGX', 'XAF', 'XOF']);
/** A webhook older than this is refused (a replayed body). */
const WEBHOOK_TOLERANCE_S = 5 * 60;

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export class PaddleVerifier {
  constructor(private readonly cfg: PaddleConfig) {}

  /** The public values the game needs to open Paddle's checkout. */
  get client(): { token: string; environment: 'sandbox' | 'production' } {
    return { token: this.cfg.clientToken, environment: this.cfg.environment };
  }

  private get base(): string {
    return this.cfg.environment === 'sandbox' ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com';
  }

  private async api(path: string, method: 'GET' | 'POST', body?: unknown): Promise<Record<string, unknown>> {
    const res = await this.cfg.fetch(`${this.base}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.cfg.apiKey}`, 'content-type': 'application/json', 'paddle-version': '1' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    if (res.status === 404) throw new PurchaseError('This web purchase is unknown.');
    if (!res.ok) throw new Error(`Paddle answered ${res.status}.`);
    return obj(obj(JSON.parse(text)).data);
  }

  /**
   * The price for every regional tier of a catalog price, as Paddle unit-price overrides. Tier A (full price) is
   * the item's own price; B to D are overrides for their countries. A tier whose price equals the full price is left out.
   */
  static overrides(usd: number): { country_codes: string[]; unit_price: { amount: string; currency_code: 'USD' } }[] {
    const byTier = countriesByTier();
    return (['B', 'C', 'D'] as Exclude<PriceTier, 'A'>[])
      .map((t) => ({ t, price: tierPrice(usd, t, WEB_FLOOR_USD) }))
      .filter(({ price }) => price < usd)
      .map(({ t, price }) => ({ country_codes: byTier[t], unit_price: { amount: String(Math.round(price * 100)), currency_code: 'USD' as const } }));
  }

  /** Create the checkout transaction for one purchase intent. */
  async createTransaction(p: { accountToken: string; playerId: string; productName: string; storeProductId: string; usd: number }): Promise<{ transactionId: string }> {
    const data = await this.api('/transactions', 'POST', {
      collection_mode: 'automatic',
      items: [
        {
          quantity: 1,
          price: {
            description: p.productName,
            name: p.productName,
            tax_mode: 'account_setting',
            unit_price: { amount: String(Math.round(p.usd * 100)), currency_code: 'USD' },
            unit_price_overrides: PaddleVerifier.overrides(p.usd),
            quantity: { minimum: 1, maximum: 1 },
            product: { name: p.productName, tax_category: this.cfg.taxCategory ?? 'standard', custom_data: { storeProductId: p.storeProductId } },
          },
        },
      ],
      custom_data: { accountToken: p.accountToken, storeProductId: p.storeProductId, playerId: p.playerId },
    });
    const id = str(data.id);
    if (!id) throw new Error('Paddle did not return a transaction id.');
    return { transactionId: id };
  }

  /** Read a transaction from Paddle (the receipt check). */
  async transaction(receipt: unknown): Promise<PaddleTransaction> {
    if (typeof receipt !== 'string' || !/^txn_[A-Za-z0-9]{6,64}$/.test(receipt)) throw new PurchaseError('This is not a web purchase receipt.');
    return this.parse(await this.api(`/transactions/${receipt}`, 'GET'));
  }

  /** A transaction object (API answer or webhook `data`) as the server uses it. */
  parse(data: Record<string, unknown>): PaddleTransaction {
    const id = str(data.id);
    if (!id) throw new PurchaseError('This is not a web purchase receipt.');
    const status = str(data.status) ?? 'unknown';
    const custom = obj(data.custom_data);
    const totals = obj(obj(data.details).totals);
    const currency = str(data.currency_code) ?? str(totals.currency_code);
    const total = Number(str(totals.grand_total) ?? str(totals.total) ?? NaN);
    const exponent = currency && ZERO_DECIMAL.has(currency) ? 0 : 2;
    const items = Array.isArray(data.items) ? data.items : [];
    if (items.length !== 1) throw new PurchaseError('A web purchase must hold exactly one item.');
    const quantity = Number(obj(items[0]).quantity ?? 1);
    if (quantity !== 1) throw new PurchaseError('A web purchase must hold exactly one item.');
    return {
      id,
      status,
      paid: status === 'paid' || status === 'completed',
      accountToken: str(custom.accountToken)?.toLowerCase() ?? null,
      storeProductId: str(custom.storeProductId),
      playerId: str(custom.playerId),
      currency,
      priceMicros: Number.isFinite(total) && total > 0 ? Math.round(total * 10 ** (6 - exponent)) : null,
      country: str(obj(data.address).country_code) ?? null,
      environment: this.cfg.environment === 'sandbox' ? 'Sandbox' : 'Production',
    };
  }

  /**
   * Check a webhook's `Paddle-Signature` (`ts=…;h1=…`, HMAC-SHA256 of `ts:rawBody` with the secret key) and read
   * it. Throws PurchaseError for a bad or stale signature; the body must be the exact bytes Paddle sent.
   */
  event(signature: string | undefined, rawBody: string): PaddleEvent {
    const parts = Object.fromEntries(
      String(signature ?? '')
        .split(';')
        .map((kv) => kv.split('=') as [string, string])
        .filter((kv) => kv.length === 2),
    );
    const ts = Number(parts.ts);
    const h1 = parts.h1 ?? '';
    if (!Number.isInteger(ts) || !/^[0-9a-f]{64}$/.test(h1)) throw new PurchaseError('Unsigned web purchase notification.');
    if (Math.abs(this.cfg.now() / 1000 - ts) > WEBHOOK_TOLERANCE_S) throw new PurchaseError('Stale web purchase notification.');
    const want = createHmac('sha256', this.cfg.webhookSecret).update(`${ts}:${rawBody}`).digest();
    if (!timingSafeEqual(want, Buffer.from(h1, 'hex'))) throw new PurchaseError('Bad web purchase notification signature.');
    const body = obj(JSON.parse(rawBody));
    const eventId = str(body.event_id) ?? `${ts}`;
    const type = str(body.event_type) ?? 'unknown';
    const data = obj(body.data);
    if (type === 'transaction.completed' || type === 'transaction.paid') return { kind: 'paid', eventId, transaction: this.parse(data) };
    if (type === 'adjustment.created' || type === 'adjustment.updated') {
      const action = str(data.action);
      const transactionId = str(data.transaction_id);
      if (transactionId && str(data.status) === 'approved' && (action === 'refund' || action === 'chargeback')) {
        const at = Date.parse(str(data.updated_at) ?? str(data.created_at) ?? '');
        return { kind: 'refunded', eventId, transactionId, at: Number.isFinite(at) ? at : this.cfg.now(), why: action };
      }
    }
    return { kind: 'ignored', eventId, type };
  }
}

/** The tier the web checkout gives a country (shown in the Store as the price the checkout will ask). */
export function webPriceFor(usd: number, country: string | null): number {
  return tierPrice(usd, tierOf(country), WEB_FLOOR_USD);
}
