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

describe('step 6 never rings a +1 that cannot be tapped (RUN-2, partial)', () => {
  it('a disabled +1 (Courtyard still being built) gets no ring; an enabled one does', async () => {
    const { controller, analytics } = await buildHud();
    tut = new Tutorial(controller, analytics, document.body);
    controller.dispatch({ type: 'tutorial', step: 5, done: false });
    tut.start();
    const row = document.createElement('div');
    row.className = 'troop-row';
    const plus = document.createElement('button');
    plus.className = 'btn primary';
    plus.disabled = true;
    plus.getBoundingClientRect = () => ({ left: 10, top: 300, width: 60, height: 44, right: 70, bottom: 344, x: 10, y: 300, toJSON: () => ({}) }) as DOMRect;
    row.append(plus);
    document.body.append(row);
    const ring = document.querySelector('.tut-ring') as HTMLElement;
    (tut as unknown as { tick(): void }).tick();
    expect(ring.hidden).toBe(true);
    plus.disabled = false;
    (tut as unknown as { tick(): void }).tick();
    expect(ring.hidden).toBe(false);
    row.remove();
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

describe('step 6 says when the Courtyard is ready (RUN-2, release audit INT-08)', () => {
  it('while the first Courtyard is being built the bubble gives the time left; once built, the usual line', async () => {
    const { controller, analytics } = await buildHud();
    const now = controller.now();
    const s = structuredClone(controller.state);
    s.buildings = s.buildings.filter((b) => b.type !== 'army_camp');
    s.buildings.push({ id: 'cy', type: 'army_camp', level: 0, x: 30, y: 30, upgrade: { toLevel: 1, startedAt: now, endsAt: now + 5 * 60_000, cost: {} }, collector: null } as never);
    s.tutorial = { ...s.tutorial, step: 5, done: false };
    await controller.replace(s);
    tut = new Tutorial(controller, analytics, document.body);
    tut.start();
    (tut as unknown as { tick(): void }).tick();
    const bubble = () => (document.querySelector('.tut-bubble') as HTMLElement).textContent ?? '';
    expect(bubble()).toContain('Your Squad Courtyard is still being built');
    expect(bubble()).toMatch(/5m|4m/);
    const built = structuredClone(controller.state);
    built.buildings.find((b) => b.id === 'cy')!.level = 1;
    built.buildings.find((b) => b.id === 'cy')!.upgrade = null;
    await controller.replace(built);
    (tut as unknown as { tick(): void }).tick();
    expect(bubble()).not.toContain('still being built');
    expect(bubble()).toContain('Open the Army panel and train some Shinobi');
  });
});

describe('in a dialog the bubble keeps off its title row and close button (RUN-2, 2026-12-08)', () => {
  it('ring at the bottom and the title at the top: the bubble goes just under the title row', async () => {
    const { controller, analytics } = await buildHud();
    tut = new Tutorial(controller, analytics, document.body);
    controller.dispatch({ type: 'tutorial', step: 5, done: false });
    tut.start();
    const rect = (top: number, height: number, left = 12, width = 336) => () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
    // 360x640, as measured in Chromium: dialog 84-556, title row 84-154, the ringed +1 at 481-539.
    const inner = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 640 });
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const modal = document.createElement('div');
    modal.className = 'modal';
    const head = document.createElement('div');
    head.className = 'modal-head';
    head.getBoundingClientRect = rect(84, 70);
    const row = document.createElement('div');
    row.className = 'troop-row';
    const plus = document.createElement('button');
    plus.className = 'btn primary';
    plus.getBoundingClientRect = rect(481, 58, 28, 84);
    row.append(plus);
    modal.append(head, row);
    backdrop.append(modal);
    document.body.append(backdrop);
    const bubble = document.querySelector('.tut-bubble') as HTMLElement;
    bubble.getBoundingClientRect = rect(0, 122);
    (tut as unknown as { tick(): void }).tick();
    const top = parseInt(bubble.style.top, 10);
    expect(top).toBeGreaterThanOrEqual(154);
    expect(top + 122).toBeLessThan(481 - 8);
    backdrop.remove();
    if (inner) Object.defineProperty(window, 'innerHeight', inner);
  });
});
