// @vitest-environment happy-dom
/**
 * SOAK-1 (blueprint 2026-11-27): every buy button ever drawn was kept in a set that was pruned only when a purchase
 * started, so each closed Store window stayed in memory for the session. The Store keeps no reference to a button
 * that has left the page, and a purchase still updates the buttons on screen (purchase-guard.dom.test.ts).
 */
import { describe, expect, it } from 'vitest';
import { buildHud } from './harness';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('the Store keeps nothing of a closed window (SOAK-1)', () => {
  it('thirty opens and closes leave no buy button held', async () => {
    const { hud } = await buildHud();
    const h = hud as unknown as { econ: Record<string, unknown> & { openStore(t: string): void }; closeAllModals(): void };
    for (let i = 0; i < 30; i++) {
      h.econ.openStore('moonstones');
      await tick();
      h.closeAllModals();
      await tick();
    }
    // Whatever the Store holds of its buttons (any Set or array field), none of it is off the page.
    const held: HTMLElement[] = [];
    for (const v of Object.values(h.econ)) {
      if (v instanceof Set || Array.isArray(v)) for (const x of v) if (x instanceof HTMLElement) held.push(x);
    }
    expect(held.filter((b) => !b.isConnected)).toHaveLength(0);
  });
});
