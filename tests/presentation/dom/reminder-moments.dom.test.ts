// @vitest-environment happy-dom
/**
 * Money audit 2026-12-08 M-33 (G-03): the first raid on the village brings the reminders question (after the
 * tutorial, reminders still off until the player says yes); a device that already said yes is not asked.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BattleRecord } from '../../../src/gameplay/sim/battle/types';
import { buildHud } from './harness';

afterEach(() => localStorage.clear());

const raid = (at: number) => ({ id: `d${at}`, kind: 'defense', at, opponentName: 'Raider' }) as unknown as BattleRecord;

describe('G-03: the reminders question at the first raid on the village', () => {
  it('asks once after a raid, and the answer is the player\'s', async () => {
    const { hud, controller } = await buildHud();
    controller.dispatch({ type: 'tutorial', step: 9, done: true });
    const tick = () => (hud as unknown as { everySecond(): void }).everySecond();
    tick();
    await Promise.resolve();
    expect(document.querySelector('.modal-root .modal')).toBeNull();
    controller.state.defenseLog = [raid(controller.now() - 1000)];
    tick();
    await Promise.resolve();
    expect(document.querySelectorAll('.modal-root .modal')).toHaveLength(1);
    expect(document.querySelector('.modal-root .modal')!.textContent).toContain('timers');
    expect(JSON.parse(localStorage.getItem('tk.notifyAsks')!).moments).toEqual(['village_raid']);
  });
});
