/**
 * Money audit 2026-12-08 M-33 (G-03): the reminders question at moments of value, up to three times, never twice
 * in a week, each moment once. Whether the reminders go on stays the player's answer (the HUD sets nothing here).
 */
import { describe, expect, it } from 'vitest';
import { REMINDER_ASK_GAP_MS, REMINDER_ASKS_MAX, takeReminderAsk, type SmallStore } from '../../../src/presentation/ui/reminderAsk';

function store(init: Record<string, string> = {}): SmallStore {
  const m = new Map(Object.entries(init));
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
}

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 8);

describe('G-03: when the reminders question may be asked', () => {
  it('three moments, each once, a week apart', () => {
    const s = store();
    expect(takeReminderAsk(s, 'long_upgrade', T)).toBe(true);
    expect(takeReminderAsk(s, 'long_upgrade', T + 30 * DAY)).toBe(false);
    expect(takeReminderAsk(s, 'village_raid', T + 6 * DAY)).toBe(false);
    expect(takeReminderAsk(s, 'village_raid', T + 7 * DAY)).toBe(true);
    expect(takeReminderAsk(s, 'alliance_war', T + 8 * DAY)).toBe(false);
    expect(takeReminderAsk(s, 'alliance_war', T + 14 * DAY)).toBe(true);
    expect(REMINDER_ASKS_MAX).toBe(3);
    expect(REMINDER_ASK_GAP_MS).toBe(7 * DAY);
  });

  it('a device asked under the old one-shot rule keeps that ask counted', () => {
    const s = store({ 'tk.notifyAsked': '1' });
    expect(takeReminderAsk(s, 'long_upgrade', T)).toBe(false);
    expect(takeReminderAsk(s, 'village_raid', T)).toBe(true);
  });

  it('storage that refuses the write never asks', () => {
    const s: SmallStore = {
      get: () => null,
      set: () => {
        throw new Error('full');
      },
    };
    expect(takeReminderAsk(s, 'village_raid', T)).toBe(false);
  });
});
