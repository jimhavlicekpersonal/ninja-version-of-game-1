// @vitest-environment happy-dom
/** REQ-B (2026-12-08): the Gauntlet board in the Events panel. */
import { describe, expect, it } from 'vitest';
import { activeGoalEvents } from '../../../src/gameplay/sim/goalEvents';
import { defaultData } from '../../../src/gameplay/sim/data';
import { DailyUi, type GauntletBoard } from '../../../src/presentation/ui/dailyUi';
import { startGame } from './harness';

const HOUR = 3_600_000;
function gauntletTime(): number {
  for (let t = Date.UTC(2026, 3, 6, 12); ; t += HOUR) if (activeGoalEvents(t, defaultData).some((e) => e.goal.kind === 'gauntlet')) return t + HOUR;
}

async function open(board: ((key: string) => Promise<GauntletBoard> | null) | undefined) {
  document.body.innerHTML = '';
  const { controller } = await startGame(defaultData, gauntletTime());
  let body: HTMLElement | null = null;
  const ui = new DailyUi(
    { c: controller, modal: (_title: string, b: HTMLElement) => ((body = b), document.body.append(b), { close: () => undefined }) as never, confirm: async () => true, toast: () => undefined, closeAllModals: () => undefined } as never,
    { gauntletBoard: board },
  );
  ui.openEvents();
  await new Promise((r) => setTimeout(r, 0));
  return body! as HTMLElement;
}

describe('Gauntlet board (REQ-B)', () => {
  it('lists friends best first and marks the player; says when the own village is not on the server', async () => {
    const keys: string[] = [];
    const body = await open((key) => {
      keys.push(key);
      return Promise.resolve({ held: false, entries: [{ name: 'Bo', keep: 4, stars: 3, destruction: 100, me: false }, { name: 'Cy', keep: 4, stars: 1, destruction: 52, me: false }] });
    });
    const box = body.querySelector('.gauntlet-board')!;
    expect(keys).toHaveLength(1);
    expect(box.textContent).toContain('Friends on this Gauntlet');
    const rows = [...box.querySelectorAll('.log-row')].map((r) => r.textContent);
    expect(rows[0]).toContain('Bo');
    expect(rows[0]).toContain('Keep 4');
    expect(rows[0]).toContain('3★');
    expect(rows[1]).toContain('Cy');
    expect(box.textContent).toContain('once your village is kept on the server');
  });

  it('with only the player listed it says no friend has a result; offline there is no board', async () => {
    const body = await open(() => Promise.resolve({ held: true, entries: [{ name: 'Ann', keep: 2, stars: 0, destruction: 40, me: true }] }));
    const box = body.querySelector('.gauntlet-board')!;
    expect(box.textContent).toContain('No friend or Gang mate has a result here yet.');
    expect(box.querySelector('.log-row.current')!.textContent).toContain('Ann');
    expect((await open(() => null)).querySelector('.gauntlet-board')).toBeNull();
  });
});
