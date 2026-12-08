// @vitest-environment happy-dom
/**
 * Money audit 2026-12-08 M-29 (C-06): a paid receipt the server refuses for good is told once, in a dialog with the
 * reason, a reference for support and a support link (the text comes from `t()`, English in locales/en/ui.json).
 */
import { describe, expect, it } from 'vitest';
import { ServerError } from '../../../src/backend/net/ports';
import type { StoreReceipt } from '../../../src/backend/payments/provider';
import { buildHud } from './harness';

describe('C-06: the refused-purchase message', () => {
  it('shows the reason, the reference and a support link, once', async () => {
    const { controller } = await buildHud();
    controller.purchaseVerifier = () => ({
      intent: async () => ({ accountToken: 't', storeProductId: 'x' }),
      redeem: async () => {
        throw new ServerError(409, 'conflict', 'This purchase belongs to another player.');
      },
      history: async () => [],
    });
    const receipt: StoreReceipt = { store: 'google', storeProductId: 'jade_vault', receipt: 'tok', storeTransactionId: 'GPA.1234' };
    await controller.deliverReceipt(receipt);
    const box = document.querySelector('[data-id="purchase-refused"]');
    expect(box).not.toBeNull();
    expect(box!.textContent).toContain('This purchase belongs to another player.');
    expect(box!.textContent).toContain('google:GPA.1234');
    expect(box!.querySelector('a[href*="support"], button')).not.toBeNull();
    await controller.deliverReceipt(receipt);
    expect(document.querySelectorAll('[data-id="purchase-refused"]')).toHaveLength(1);
  });
});
