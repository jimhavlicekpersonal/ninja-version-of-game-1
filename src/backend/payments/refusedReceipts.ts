/**
 * Money audit 2026-12-08 M-29 (C-06): paid store receipts the server refused for good, kept on this device (never
 * in the save, never sent anywhere) so the game stops sending them at every start, tells the player once, and
 * support can be given the reference (the message the player sees names it).
 */
import type { RefusedReceipt, RefusedReceiptLog } from '../../gameplay/control/controller';
import type { KeyValue } from '../net/connection';

const KEY = 'tk.purchases.refused';
/** Enough for any real case; a list that grows without end is a bug somewhere else. */
const MAX = 20;

function valid(e: unknown): e is RefusedReceipt {
  const r = e as Partial<RefusedReceipt> | null;
  return Boolean(r) && typeof r!.reference === 'string' && typeof r!.storeProductId === 'string' && typeof r!.code === 'string' && typeof r!.message === 'string' && typeof r!.at === 'number';
}

export function storedRefusedLog(kv: KeyValue): RefusedReceiptLog {
  const read = (): RefusedReceipt[] => {
    try {
      const v = JSON.parse(kv.get(KEY) ?? '[]') as unknown;
      return Array.isArray(v) ? v.filter(valid) : [];
    } catch {
      return [];
    }
  };
  // A device that cannot store the list still stops retrying for this session.
  const session: RefusedReceipt[] = [];
  const all = () => {
    const stored = read();
    return [...stored, ...session.filter((s) => !stored.some((x) => x.reference === s.reference))];
  };
  return {
    has: (ref) => all().some((e) => e.reference === ref),
    add: (e) => {
      const list = all();
      if (list.some((x) => x.reference === e.reference)) return;
      session.push(e);
      const next = [...list, e].slice(-MAX);
      if (kv.trySet) kv.trySet(KEY, JSON.stringify(next));
      else kv.set(KEY, JSON.stringify(next));
    },
    list: all,
  };
}
