/**
 * Purchases on the public web build (owner decision D-B, 2026-12-08: a full paid web game), through Paddle
 * Billing, a merchant of record that sells in every market and handles its sales tax and VAT.
 *
 * Every web purchase goes through the server: the game asks for an intent (age cap, offer checks), the server
 * creates the checkout transaction (`POST /v1/purchases/web/checkout`), the game opens Paddle's checkout for it,
 * and once Paddle says it is paid the game redeems the transaction id like a store receipt. The id is remembered
 * on this device from the moment the checkout opens, so a page closed during or after payment is still
 * delivered at the next start (`unfinished`, checked with the server first so an abandoned checkout is dropped).
 * Without a server that lists `purchases-web` (offline, no server, an older server) nothing can be bought.
 */
import type { KeyValue } from '../net/connection';
import type { WebCheckoutResponse, WebCheckoutStatusResponse, WebPricesResponse } from '../net/protocol';
import type { PaymentProvider, PaymentResult, ProductRequest, StorePrice, StoreReceipt } from './provider';

/** The server side the provider needs (`Connection.webCheckout()`), or null when buying on the web is impossible now. */
export interface WebCheckoutServer {
  open(accountToken: string): Promise<WebCheckoutResponse>;
  status(transactionId: string): Promise<WebCheckoutStatusResponse['status']>;
  prices(): Promise<WebPricesResponse>;
}

/** What the checkout window reported. */
export type CheckoutEnd = 'completed' | 'closed' | 'failed';

/** Opens the payment provider's checkout for a transaction and resolves when it completes or is closed. */
export type OpenCheckout = (c: WebCheckoutResponse) => Promise<CheckoutEnd>;

/** A checkout opened on this device and not delivered yet. */
interface Pending {
  storeProductId: string;
  at: number;
}

const KEY = 'tk.web.pendingCheckouts';
/** An unpaid checkout is forgotten after this long (Paddle's own checkouts expire well before). */
export const PENDING_FORGET_MS = 7 * 24 * 3_600_000;

export class WebCheckoutPaymentProvider implements PaymentProvider {
  readonly name = 'web';
  readonly store = 'web' as const;

  constructor(
    private readonly server: () => WebCheckoutServer | null,
    private readonly openCheckout: OpenCheckout,
    private readonly kv: KeyValue,
    private readonly now: () => number = () => Date.now(),
    private readonly locale: () => string | undefined = () => undefined,
  ) {}

  available(): boolean {
    return this.server() !== null;
  }

  private pending(): Record<string, Pending> {
    try {
      const v = JSON.parse(this.kv.get(KEY) ?? '{}') as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Pending>) : {};
    } catch {
      return {};
    }
  }

  private setPending(p: Record<string, Pending>): void {
    this.kv.set(KEY, JSON.stringify(p));
  }

  private remember(transactionId: string, storeProductId: string): void {
    this.setPending({ ...this.pending(), [transactionId]: { storeProductId, at: this.now() } });
  }

  private forget(transactionId: string): void {
    const p = this.pending();
    delete p[transactionId];
    this.setPending(p);
  }

  async purchase(req: ProductRequest): Promise<PaymentResult> {
    const server = this.server();
    // A web purchase without the server's intent could never be checked: refuse before anything is charged.
    if (!server || !req.accountToken || !req.storeProductId) return { ok: false, reason: 'unavailable', message: 'Connect to the internet to buy. Nothing was charged.' };
    let checkout: WebCheckoutResponse;
    try {
      checkout = await server.open(req.accountToken);
    } catch (e) {
      return { ok: false, reason: 'failed', message: (e as Error).message || 'The checkout could not be opened. Nothing was charged.' };
    }
    this.remember(checkout.transactionId, req.storeProductId);
    let end: CheckoutEnd;
    try {
      end = await this.openCheckout(checkout);
    } catch {
      end = 'failed';
    }
    const receipt: StoreReceipt = { store: 'web', storeProductId: req.storeProductId, receipt: checkout.transactionId, storeTransactionId: checkout.transactionId };
    if (end === 'completed') return { ok: true, transactionId: checkout.transactionId, receipt };
    // Closed or failed: ask the server whether it was paid anyway (a payment can finish as the window closes).
    const status = await server.status(checkout.transactionId).catch(() => 'open' as const);
    if (status === 'paid') return { ok: true, transactionId: checkout.transactionId, receipt };
    if (status === 'closed') this.forget(checkout.transactionId);
    return end === 'closed' ? { ok: false, reason: 'cancelled', message: 'Purchase cancelled. Nothing was charged.' } : { ok: false, reason: 'failed', message: 'The payment did not go through. Nothing was charged.' };
  }

  async finish(receipt: StoreReceipt): Promise<void> {
    this.forget(receipt.receipt);
  }

  /** Checkouts opened here that the server says were paid and are not delivered yet; unpaid old ones are dropped. */
  async unfinished(): Promise<StoreReceipt[]> {
    const server = this.server();
    if (!server) return [];
    const out: StoreReceipt[] = [];
    for (const [id, p] of Object.entries(this.pending())) {
      const status = await server.status(id).catch(() => null);
      if (status === 'paid') out.push({ store: 'web', storeProductId: p.storeProductId, receipt: id, storeTransactionId: id });
      else if (status === 'closed' || (status === 'open' && this.now() - p.at > PENDING_FORGET_MS)) this.forget(id);
    }
    return out;
  }

  /** The web checkout's price for this player's country (regional tiers), formatted in US dollars. */
  async prices(storeProductIds: string[]): Promise<Record<string, StorePrice>> {
    const server = this.server();
    if (!server) return {};
    const { usd } = await server.prices();
    const fmt = new Intl.NumberFormat(this.locale(), { style: 'currency', currency: 'USD' });
    const out: Record<string, StorePrice> = {};
    for (const id of storeProductIds) {
      const v = usd[id];
      if (typeof v === 'number') out[id] = { formatted: fmt.format(v), currency: 'USD', micros: Math.round(v * 1_000_000) };
    }
    return out;
  }
}

/** Paddle.js v2, loaded on the first purchase only (nothing from Paddle loads for players who never buy). */
const PADDLE_JS = 'https://cdn.paddle.com/paddle/v2/paddle.js';

interface PaddleGlobal {
  Environment: { set(env: string): void };
  Initialize(opts: { token: string; eventCallback: (e: { name?: string }) => void }): void;
  Checkout: { open(opts: { transactionId: string; settings?: Record<string, unknown> }): void; close(): void };
}

/**
 * Opens Paddle's overlay checkout in the page. Paddle.js is initialised once per page with the first checkout's
 * token; its events go to whichever checkout is open.
 */
export function paddleCheckout(doc: Document = document): OpenCheckout {
  let ready: Promise<PaddleGlobal> | null = null;
  let current: ((end: CheckoutEnd) => void) | null = null;
  const load = (c: WebCheckoutResponse): Promise<PaddleGlobal> =>
    (ready ??= new Promise<PaddleGlobal>((resolve, reject) => {
      const s = doc.createElement('script');
      s.src = PADDLE_JS;
      s.async = true;
      s.onload = () => {
        const P = (globalThis as unknown as { Paddle?: PaddleGlobal }).Paddle;
        if (!P) return reject(new Error('The checkout did not load.'));
        if (c.environment === 'sandbox') P.Environment.set('sandbox');
        P.Initialize({
          token: c.clientToken,
          eventCallback: (e) => {
            if (e.name === 'checkout.completed') current?.('completed');
            else if (e.name === 'checkout.closed') current?.('closed');
            else if (e.name === 'checkout.error' || e.name === 'checkout.payment.failed') current?.('failed');
          },
        });
        resolve(P);
      };
      s.onerror = () => {
        ready = null;
        reject(new Error('The checkout could not be reached. Nothing was charged.'));
      };
      doc.head.appendChild(s);
    }));
  return async (c) => {
    const P = await load(c);
    return new Promise<CheckoutEnd>((resolve) => {
      let done = false;
      current = (end) => {
        if (done || end === 'failed') {
          // A failed card can be retried inside the checkout; only completion or closing ends it.
          return;
        }
        done = true;
        current = null;
        // The completed step stays on screen until the player closes it; close it for them.
        if (end === 'completed') setTimeout(() => P.Checkout.close(), 1500);
        resolve(end);
      };
      P.Checkout.open({ transactionId: c.transactionId, settings: { displayMode: 'overlay', allowLogout: false } });
    });
  };
}
