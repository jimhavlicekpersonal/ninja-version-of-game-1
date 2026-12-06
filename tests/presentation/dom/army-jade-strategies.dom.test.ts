// @vitest-environment happy-dom
/** Army panel: Jade buys warriors ready now (+1, +5, +10, as many as fit, a whole suggested army), and prebuilt strategies train in one tap. */
import { describe, expect, it } from 'vitest';
import { buildHud } from './harness';

const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => {
  for (let i = 0; i < 6; i++) await tick();
};

async function armyVillage(dew: number) {
  const env = await buildHud();
  const { controller } = env;
  controller.dispatch({ type: 'tutorial', step: 9, done: true });
  const at = controller.state.buildings[0];
  controller.state.buildings.push(
    { id: 'dojo-t', type: 'burrow_barracks', level: 6, x: at.x + 6, y: at.y + 6, upgrade: null, collector: null } as never,
    { id: 'camp-t', type: 'army_camp', level: 2, x: at.x + 10, y: at.y + 6, upgrade: null, collector: null } as never,
  );
  controller.state.resources.dew = dew;
  (env.hud as unknown as { openTraining(): void }).openTraining();
  await settle();
  return env;
}

describe('Army panel Jade buys (warriors ready now, 2026-12-06)', () => {
  it('shows +1, +5 and as-many-as-fit buy buttons when Provisions run short, each asking before it spends', async () => {
    const { controller } = await armyVillage(0);
    const card = document.querySelector('.army-card') as HTMLElement;
    const buys = [...card.querySelectorAll<HTMLButtonElement>('.army-buys .btn.buy')];
    const ids = buys.map((b) => b.dataset.id);
    expect(ids).toContain('buy-train-1');
    expect(ids).toContain('buy-train-5');
    expect(buys.at(-1)!.textContent).toMatch(/^Buy \+\d+/);
    const jade = controller.state.resources.moonstones;
    card.querySelector<HTMLButtonElement>('[data-id="buy-train-1"]')!.click();
    await settle();
    // A confirm step, nothing spent yet.
    expect(document.querySelectorAll('.modal-backdrop:not(.out)').length).toBeGreaterThan(1);
    expect(controller.state.resources.moonstones).toBe(jade);
  });

  it('offers them with Provisions in storage too, and the confirm says what leaves storage', async () => {
    await armyVillage(1e6);
    const card = document.querySelector('.army-card') as HTMLElement;
    expect(card.querySelectorAll('.army-buys .btn.buy').length).toBeGreaterThan(1);
    card.querySelector<HTMLButtonElement>('[data-id="buy-train-5"]')!.click();
    await settle();
    const top = [...document.querySelectorAll('.modal-backdrop:not(.out)')].at(-1)!;
    expect(top.textContent).toMatch(/ready now for \d+ Jade\?/);
    expect(top.textContent).toMatch(/also uses [\d,]+ Provisions from your storage/);
  });

  it('confirming delivers the warriors ready: in the army, none queued', async () => {
    const { controller } = await armyVillage(0);
    const jade = controller.state.resources.moonstones;
    (document.querySelector('.army-card [data-id="buy-train-5"]') as HTMLButtonElement).click();
    await settle();
    const top = [...document.querySelectorAll('.modal-backdrop:not(.out)')].at(-1)!;
    [...top.querySelectorAll<HTMLButtonElement>('button')].find((b) => /^Spend/.test(b.textContent ?? ''))!.click();
    await settle();
    expect(Object.values(controller.state.army).reduce((a, b) => a + b, 0)).toBe(5);
    expect(controller.state.training).toHaveLength(0);
    expect(controller.state.resources.moonstones).toBeLessThan(jade);
  });

  it('the Suggested army and each strategy carry one combined Jade price', async () => {
    const { controller } = await armyVillage(0);
    const buy = document.querySelector<HTMLButtonElement>('[data-id="buy-army-suggested"]')!;
    expect(buy.textContent).toMatch(/^Buy all\d/);
    expect(document.querySelectorAll('[data-id="strategies"] .btn.buy').length).toBeGreaterThan(0);
    buy.click();
    await settle();
    const top = [...document.querySelectorAll('.modal-backdrop:not(.out)')].at(-1)!;
    [...top.querySelectorAll<HTMLButtonElement>('button')].find((b) => /^Spend/.test(b.textContent ?? ''))!.click();
    await settle();
    expect(Object.values(controller.state.army).reduce((a, b) => a + b, 0)).toBeGreaterThan(5);
    expect(controller.state.training).toHaveLength(0);
    // Nothing left to buy: the button is gone.
    expect(document.querySelector('[data-id="buy-army-suggested"]')).toBeNull();
  });
});

describe('Army panel prebuilt strategies', () => {
  it('lists named strategies under the suggested army; Train queues one', async () => {
    const { controller } = await armyVillage(1e6);
    const box = document.querySelector('[data-id="strategies"]') as HTMLDetailsElement;
    expect(box).toBeTruthy();
    const rows = [...box.querySelectorAll<HTMLElement>('.stack-row.refill')];
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.querySelector('.strategy-note')?.textContent?.length).toBeGreaterThan(10);
    rows[0].querySelector<HTMLButtonElement>('.btn.sky')!.click();
    await settle();
    expect(controller.state.training.length).toBeGreaterThan(0);
  });
});
