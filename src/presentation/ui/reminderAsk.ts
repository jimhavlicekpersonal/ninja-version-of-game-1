/**
 * Money audit 2026-12-08 M-33 (G-03): when the game may ask whether the player wants reminders. Notifications stay
 * off until the player says yes; the question comes at moments of value (the first long upgrade, the first raid on
 * the village, the first Alliance War attack), each at most once, at most three times in all, and never twice in a
 * week. Kept on the device (`tk.notifyAsks`), never in the save.
 */
export type ReminderMoment = 'long_upgrade' | 'village_raid' | 'alliance_war';

export interface SmallStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

const KEY = 'tk.notifyAsks';
/** Before G-03 the one question after the first long timer was recorded here. */
const OLD_KEY = 'tk.notifyAsked';
export const REMINDER_ASKS_MAX = 3;
export const REMINDER_ASK_GAP_MS = 7 * 86_400_000;

interface Asks {
  moments: ReminderMoment[];
  last: number;
}

function read(store: SmallStore): Asks {
  try {
    const v = JSON.parse(store.get(KEY) ?? 'null') as Partial<Asks> | null;
    if (v && Array.isArray(v.moments) && typeof v.last === 'number') return { moments: v.moments.filter((m): m is ReminderMoment => typeof m === 'string'), last: v.last };
  } catch {
    /* unreadable: as if never asked, below */
  }
  // A device that was asked under the old rule: that was the long-upgrade moment, at an unknown time.
  return store.get(OLD_KEY) ? { moments: ['long_upgrade'], last: 0 } : { moments: [], last: 0 };
}

/** May the question be asked now for this moment? If so it is recorded as asked (whatever the answer will be). */
export function takeReminderAsk(store: SmallStore, moment: ReminderMoment, now: number): boolean {
  const asks = read(store);
  if (asks.moments.includes(moment) || asks.moments.length >= REMINDER_ASKS_MAX) return false;
  if (asks.last && now - asks.last < REMINDER_ASK_GAP_MS) return false;
  try {
    store.set(KEY, JSON.stringify({ moments: [...asks.moments, moment], last: now }));
  } catch {
    return false; // storage refused: never risk asking again and again
  }
  return true;
}

export const browserStore: SmallStore = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => localStorage.setItem(k, v),
};
