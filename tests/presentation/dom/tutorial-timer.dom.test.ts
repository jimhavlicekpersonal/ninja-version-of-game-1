// @vitest-environment happy-dom
/**
 * X-2 (blueprint 2026-11-27): the tutorial's 400 ms timer was cleared only when the tutorial finished, so a test that
 * left it running failed the whole Vitest run with "document is not defined" after its page was torn down.
 * RUN-4: three fast taps on "Skip tutorial" opened three stacked confirmation dialogs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tutorial } from '../../../src/presentation/ui/tutorial';
import { buildHud } from './harness';

let tut: Tutorial | null = null;
afterEach(() => {
  tut?.stop();
  tut = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the tutorial timer (X-2)', () => {
  it('stop() clears the interval, and start() never leaves two', async () => {
    const { controller, analytics } = await buildHud();
    vi.useFakeTimers();
    tut = new Tutorial(controller, analytics, document.body);
    controller.dispatch({ type: 'tutorial', step: 2, done: false });
    const before = vi.getTimerCount();
    tut.start();
    tut.start();
    expect(vi.getTimerCount()).toBe(before + 1);
    tut.stop();
    expect(vi.getTimerCount()).toBe(before);
  });

  it('a tick after the page is gone returns quietly', async () => {
    const { controller, analytics } = await buildHud();
    tut = new Tutorial(controller, analytics, document.body);
    controller.dispatch({ type: 'tutorial', step: 2, done: false });
    tut.start();
    vi.stubGlobal('document', undefined);
    expect(() => (tut as unknown as { tick(): void }).tick()).not.toThrow();
  });
});

describe('Skip tutorial asks once however fast it is tapped (RUN-4)', () => {
  it('three taps open one question; after the answer, a tap asks again', async () => {
    const { controller, analytics } = await buildHud();
    const pending: ((yes: boolean) => void)[] = [];
    tut = new Tutorial(controller, analytics, document.body, () => new Promise<boolean>((r) => pending.push(r)));
    controller.dispatch({ type: 'tutorial', step: 2, done: false });
    tut.start();
    const skip = () => (document.querySelector('[data-id="tutorial-skip"]') as HTMLButtonElement).click();
    skip();
    skip();
    skip();
    expect(pending).toHaveLength(1);
    pending[0](false);
    await new Promise((r) => setTimeout(r, 0));
    skip();
    expect(pending).toHaveLength(2);
  });
});
