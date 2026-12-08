/**
 * Money audit 2026-12-08 M-27 (C-05): a store attempt that failed (not cancelled, not pending) charged nothing, so
 * the game releases its intent with `failed` and the server ends the hold like a cancel: the one-open-intent rule
 * lets the player try the offer, the Scroll or the Stipend again at once.
 */
import { describe, expect, it } from 'vitest';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { world } from './harness';

const SCROLL = data.pass.productId;

async function adult() {
  const w = world({ shared: { payments: { apple: {} as never, google: null } } as never });
  const p = await w.player('Ann');
  await p.startVillage();
  await p.sendCommands({ stateHash: '', commands: [{ seq: 1, t: w.now(), command: { type: 'setProfile', under18: false } }] });
  return { w, p };
}

describe('C-05: a failed store attempt releases its intent', () => {
  it('after `failed` the same one-time product can be asked for again at once', async () => {
    const { p } = await adult();
    const first = await p.purchaseIntent({ store: 'apple', productId: SCROLL, under18: false });
    await expect(p.purchaseIntent({ store: 'apple', productId: SCROLL, under18: false })).rejects.toMatchObject({ code: 'purchase_refused' });
    await expect(p.releaseIntent({ accountToken: first.accountToken, outcome: 'failed' })).resolves.toEqual({ changed: true });
    await expect(p.purchaseIntent({ store: 'apple', productId: SCROLL, under18: false })).resolves.toMatchObject({ accountToken: expect.any(String) });
  });

  it('`pending` still holds, and any other outcome is refused', async () => {
    const { p } = await adult();
    const first = await p.purchaseIntent({ store: 'apple', productId: SCROLL, under18: false });
    await p.releaseIntent({ accountToken: first.accountToken, outcome: 'pending' });
    await expect(p.purchaseIntent({ store: 'apple', productId: SCROLL, under18: false })).rejects.toMatchObject({ code: 'purchase_refused' });
    await expect(p.releaseIntent({ accountToken: first.accountToken, outcome: 'refunded' as never })).rejects.toMatchObject({ code: 'bad_request' });
  });
});
