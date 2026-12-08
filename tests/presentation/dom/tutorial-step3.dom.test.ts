// @vitest-environment happy-dom
/**
 * Money audit 2026-12-08 section 6 (C-01): step 2 ends with "tap it, then Collect", which left the Coin Mint's sheet
 * open over the Keep; step 3 ("tap the castle, then Upgrade") had no ring and the biggest button on screen upgraded
 * the Mint. When step 2 completes, the open sheet closes so the Keep is in view.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Tutorial } from '../../../src/presentation/ui/tutorial';
import { buildHud } from './harness';

let tut: Tutorial | null = null;
afterEach(() => {
  tut?.stop();
  tut = null;
});

describe('C-01: the tutorial closes the Mint sheet before the Keep step', () => {
  it('completing step 2 closes the open building sheet and moves to step 3', async () => {
    const { controller, analytics, hud, bus } = await buildHud();
    tut = new Tutorial(controller, analytics, document.body, undefined, () => hud.closeSheet());
    controller.dispatch({ type: 'tutorial', step: 1, done: false });
    tut.start();
    const keep = controller.state.buildings.find((b) => b.type === 'elder_toadstool')!;
    bus.emit('select', keep.id);
    const sheet = document.querySelector<HTMLElement>('#hud .sheet')!;
    expect(sheet.hidden).toBe(false);
    // Step 2's task done: a Coin Mint, and coins collected from it.
    const mint = { ...structuredClone(keep), id: 'mint-1', type: 'acorn_orchard', level: 1, upgrade: null, x: 2, y: 2 };
    await controller.replace({ ...controller.state, buildings: [...controller.state.buildings, mint], stats: { ...controller.state.stats, collectedAcorns: 5 } });
    (tut as unknown as { tick(): void }).tick();
    expect(controller.state.tutorial.step).toBe(2);
    expect(sheet.hidden).toBe(true);
  });

  it('without the hook (older callers) nothing breaks', async () => {
    const { controller, analytics } = await buildHud();
    tut = new Tutorial(controller, analytics, document.body);
    controller.dispatch({ type: 'tutorial', step: 1, done: false });
    tut.start();
    const keep = controller.state.buildings.find((b) => b.type === 'elder_toadstool')!;
    const mint = { ...structuredClone(keep), id: 'mint-1', type: 'acorn_orchard', level: 1, upgrade: null, x: 2, y: 2 };
    await controller.replace({ ...controller.state, buildings: [...controller.state.buildings, mint], stats: { ...controller.state.stats, collectedAcorns: 5 } });
    (tut as unknown as { tick(): void }).tick();
    expect(controller.state.tutorial.step).toBe(2);
  });
});
