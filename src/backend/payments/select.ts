/**
 * Which purchase path a build uses, and whether it runs as the testing
 * sandbox. Kept pure so the rules are tested (audit F01/F02):
 * - the instant mock store (no money, instant success) only in the sandbox;
 * - StoreKit on iPhone outside the sandbox;
 * - Google Play Billing on Android, only in builds made with VITE_PLAY_BILLING=1
 *   (the owner turns it on once the Play products and server keys exist);
 * - the web checkout in the browser (owner decision D-B, 2026-12-08: a full paid web game), which buys only
 *   through a server that lists `purchases-web` (`payments/web.ts`);
 * - otherwise (an Android build without Play Billing) purchases are unavailable.
 */
import type { PaymentProvider } from './provider';

/**
 * The testing sandbox is opt-in by address: `?sandbox` or `?debug`, and (money audit M-06, C-08) only in a
 * development build (`npm run dev`) or a build made with VITE_ALLOW_SANDBOX=1. The public build ignores both,
 * so its players get neither the free instant store nor the time skips.
 */
export function isSandbox(search: string, build: { dev: boolean; allowSandbox: boolean } = { dev: true, allowSandbox: true }): boolean {
  if (!build.dev && !build.allowSandbox) return false;
  const q = new URLSearchParams(search);
  return q.has('sandbox') || q.has('debug');
}

/**
 * Third verification fixes 2026-11-14 (8f): the designed-but-not-live content preview (`?sandbox&preview`,
 * `withPreview`) only in a development build (`npm run dev`), or with `?debug&preview` in a build made with
 * `VITE_ALLOW_PREVIEW=1`. The deploy workflow never sets it, so the public web build always plays the shipped data.
 */
export function previewAllowed(search: string, build: { dev: boolean; allowPreview: boolean; allowSandbox?: boolean }): boolean {
  const q = new URLSearchParams(search);
  if (!isSandbox(search, { dev: build.dev, allowSandbox: build.allowSandbox ?? build.allowPreview }) || !q.has('preview')) return false;
  return build.dev || (q.has('debug') && build.allowPreview);
}

type PaymentPath = 'storekit' | 'play' | 'web' | 'mock' | 'unavailable';

export function paymentPath(platform: string, sandbox: boolean, playBilling = false): PaymentPath {
  if (sandbox) return 'mock';
  if (platform === 'ios') return 'storekit';
  if (platform === 'android') return playBilling ? 'play' : 'unavailable';
  return 'web';
}

/** Build the provider for a path (the factories are passed in so this stays free of platform code). */
export function choosePaymentProvider(path: PaymentPath, make: Record<PaymentPath, () => PaymentProvider>): PaymentProvider {
  return make[path]();
}
