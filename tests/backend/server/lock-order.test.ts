/**
 * Blueprint 2026-11-27 DB-8: raid settlement takes the players' locks (`lockPlayers`, attacker and defender), then
 * writes the defender's player row and then their village; the defender's own command batch locked the village row
 * first and then wrote the player row (`refreshBase`, the age switch). Two transactions holding one row each and
 * waiting for the other's: a deadlock, ended by Postgres after a second with a 500. Now the batch takes the player
 * lock first, as settlement does, so the two queue instead.
 */
import { describe, expect, it } from 'vitest';
import { MemoryRepo, type Repo } from '../../../server/repo';
import { world } from './harness';

describe('DB-8: a command batch locks its player before its village', () => {
  it('takes lockPlayer(me) before reading the village for update', async () => {
    const repo = new MemoryRepo();
    const calls: string[] = [];
    const tx0 = repo.transaction.bind(repo);
    (repo as { transaction: Repo['transaction'] }).transaction = (fn) =>
      tx0((tx) =>
        fn(
          new Proxy(tx, {
            get(t, k) {
              const v = (t as unknown as Record<string | symbol, unknown>)[k];
              if (k === 'lockPlayer' || k === 'getVillage') return (...a: unknown[]) => (calls.push(`${String(k)}:${String(a[0])}${k === 'getVillage' && (a[1] as { forUpdate?: boolean } | undefined)?.forUpdate ? ':forUpdate' : ''}`), (v as (...x: unknown[]) => unknown).apply(t, a));
              return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
            },
          }),
        ),
      );
    const w = world({ repo });
    const ann = await w.player('Ann');
    await ann.startVillage();
    calls.length = 0;
    await ann.sendCommands({ stateHash: '', commands: [{ seq: 1, t: w.now(), command: { type: 'setProfile', under18: false } }] });
    const firstVillage = calls.indexOf(`getVillage:${ann.id}:forUpdate`);
    expect(firstVillage).toBeGreaterThanOrEqual(0);
    expect(calls.slice(0, firstVillage)).toContain(`lockPlayer:${ann.id}`);
  });
});
