/**
 * Blueprint 2026-11-27 DB-6: only a failed connection or a timeout tripped the Redis breaker. With Redis refusing
 * writes on a live socket (out of memory, a provider quota, a demoted replica answering READONLY) every attacker was
 * granted the same defender and matchmaking never fell back to open tickets; after one failed AUTH the client kept
 * the rejected connection until the process restarted. Needs a Redis server (TEST_REDIS_URL); it changes that
 * server's maxmemory and password for a moment and puts them back.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { isBreakerError, parseRedisUrl, RedisClient, RedisError } from '../../../server/redis';
import { RedisLocks } from '../../../server/shared';

const url = process.env.TEST_REDIS_URL;
const clients: RedisClient[] = [];
afterAll(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});
const client = (o: { password?: string } = {}) => {
  const c = new RedisClient({ ...parseRedisUrl(url!), ...o, retryMs: 50 });
  clients.push(c);
  return c;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('DB-6: which Redis answers trip the breaker', () => {
  it('server-state errors do, ordinary command errors do not', () => {
    for (const m of ["OOM command not allowed when used memory > 'maxmemory'.", "READONLY You can't write against a read only replica.", 'NOAUTH Authentication required.', 'WRONGPASS invalid username-password pair', 'ERR max requests limit exceeded. Limit: 10000, Usage: 10000.', 'ERR Error running script (call to f_x): @user_script:1: OOM command not allowed', 'MISCONF Redis is configured to save RDB snapshots', 'LOADING Redis is loading the dataset in memory'])
      expect(isBreakerError(new RedisError(m)), m).toBe(true);
    for (const m of ['ERR wrong number of arguments', 'WRONGTYPE Operation against a key holding the wrong kind of value', 'ERR syntax error']) expect(isBreakerError(new RedisError(m)), m).toBe(false);
  });
});

describe.skipIf(!url)('DB-6: Redis errors on a live connection (Redis)', () => {
  it('a Redis that refuses writes trips the breaker, so match locks fall back to tickets', async () => {
    const admin = client();
    const c = client();
    const errors: string[] = [];
    const locks = new RedisLocks(c, `test:${process.pid}:${Math.random().toString(36).slice(2)}:lock:`, (use) => void errors.push(use));
    expect(locks.external).toBe(true);
    await admin.command('CONFIG', 'SET', 'maxmemory', '1');
    try {
      expect(await locks.acquire('d', 'a1', 10_000)).toBe(true); // granted, as during any outage
      expect(errors).toEqual(['locks']);
      expect(c.available).toBe(false);
      expect(locks.external).toBe(false); // matchmaking checks open tickets again
    } finally {
      await admin.command('CONFIG', 'SET', 'maxmemory', '0');
    }
    await sleep(60);
    expect(await locks.acquire('d', 'a2', 10_000)).toBe(true);
    expect(await locks.acquire('d', 'a3', 10_000)).toBe(false); // healthy again: one holder
    await locks.release('d', 'a2');
  });

  it('a failed sign-in drops the connection and trips the breaker; the next try signs in again', async () => {
    const admin = client();
    const c = client({ password: 'db6-secret' });
    // The server has no password yet: AUTH is refused.
    await expect(c.command('PING')).rejects.toThrow();
    expect(c.available).toBe(false);
    await admin.command('CONFIG', 'SET', 'requirepass', 'db6-secret');
    try {
      await sleep(60);
      expect(await c.command('PING')).toBe('PONG');
    } finally {
      await admin.command('AUTH', 'db6-secret').catch(() => undefined);
      await admin.command('CONFIG', 'SET', 'requirepass', '');
    }
  });
});
