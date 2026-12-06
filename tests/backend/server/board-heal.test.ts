/**
 * Blueprint 2026-11-27 DB-2: after a Redis outage every instance is stale and rebuilds the honor board at once. They
 * used one shared temporary key, so one instance's RENAME could land while another was still adding: the board ended
 * with a fragment of the players and both instances reported healthy. Now one instance rebuilds under a Redis lock
 * into its own key, and writes made meanwhile are mirrored into that key so the rename does not drop them.
 * Needs a Redis server (TEST_REDIS_URL).
 */
import { afterAll, describe, expect, it } from 'vitest';
import { RedisClient, type RedisCommander, type RespValue } from '../../../server/redis';
import type { Repo } from '../../../server/repo';
import { RedisLeaderboard } from '../../../server/shared';

const url = process.env.TEST_REDIS_URL;
const clients: RedisClient[] = [];
afterAll(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

const N = 1_400; // three rebuild chunks of 500
const T = Date.UTC(2026, 10, 5);
const players = Array.from({ length: N }, (_, i) => ({ id: `p${i}`, trophies: i, createdAt: T }));
const repo = { rankedPlayers: async () => players } as unknown as Repo;
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 5));
};
const idle = (b: RedisLeaderboard) => (b as unknown as { rebuilding: unknown }).rebuilding === null;

describe.skipIf(!url)('DB-2: two instances heal the honor board after an outage (Redis)', () => {
  it('ends with every player even when one instance renames while the other is still adding', async () => {
    const raw = RedisClient.fromUrl(url!);
    clients.push(raw);
    const key = `test:${process.pid}:${Math.random().toString(36).slice(2)}:board`;
    // Instance B pauses after its first ZADD until A has renamed (or 300 ms pass): the interleaving of the outage.
    let renamed: () => void = () => {};
    const aRenamed = new Promise<void>((r) => (renamed = r));
    let bAdds = 0;
    const a: RedisCommander = {
      get available() { return raw.available; },
      command: async (...args: (string | number)[]): Promise<RespValue> => {
        const r = await raw.command(...args);
        if (args.some((x) => String(x).toUpperCase().includes('RENAME'))) renamed();
        return r;
      },
    } as RedisCommander;
    const b: RedisCommander = {
      get available() { return raw.available; },
      command: async (...args: (string | number)[]): Promise<RespValue> => {
        const r = await raw.command(...args);
        if (String(args[0]).toUpperCase() === 'ZADD' && String(args[1]) !== key && ++bAdds === 1) await Promise.race([aRenamed, new Promise((s) => setTimeout(s, 300))]);
        return r;
      },
    } as RedisCommander;
    const A = new RedisLeaderboard(a, key, { repo });
    const B = new RedisLeaderboard(b, key, { repo });
    A.markStale();
    B.markStale();
    await B.top(1); // B starts its rebuild first
    await until(() => bAdds >= 1);
    await A.top(1);
    await until(() => idle(A) && idle(B));
    expect(Number(await raw.command('ZCARD', key))).toBe(N);
    expect((await A.top(1))[0]).toEqual({ id: `p${N - 1}`, trophies: N - 1 });
    expect(await raw.command('PTTL', key)).toBe(-1); // the board itself never expires
    await raw.command('DEL', key);
  });

  it('keeps an honor change written while the rebuild runs', async () => {
    const raw = RedisClient.fromUrl(url!);
    clients.push(raw);
    const key = `test:${process.pid}:${Math.random().toString(36).slice(2)}:board`;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    let started: () => void = () => {};
    const snapshotTaken = new Promise<void>((r) => (started = r));
    const slowRepo = { rankedPlayers: async () => { const snap = players.map((p) => ({ ...p })); started(); await gate; return snap; } } as unknown as Repo;
    const board = new RedisLeaderboard(raw, key, { repo: slowRepo });
    board.markStale();
    await board.top(1);
    await snapshotTaken;
    // p0 wins a raid after the snapshot was read: the live write must survive the rename.
    await board.set('p0', 99_999, T);
    release();
    await until(() => idle(board));
    expect((await board.top(1))[0]).toEqual({ id: 'p0', trophies: 99_999 });
    expect(Number(await raw.command('ZCARD', key))).toBe(N);
    await raw.command('DEL', key);
  });
});
