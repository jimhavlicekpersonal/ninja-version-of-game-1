/**
 * Blueprint 2026-11-27 DB-3: a job lease was re-entrant for its holder (`... or job_leases.holder = excluded.holder`),
 * so the "daily" dormant-account job on the hourly timer ran every hour on the holding instance (200 deletions a run,
 * 4,800 a day), and a run that outlived its interval was started again beside itself. Now a run starts only once the
 * lease has lapsed, renewals (`stillHeld`) are for the holder only, and one instance never runs a job twice at once.
 * Memory always; Postgres with TEST_DATABASE_URL.
 */
import { describe, expect, it } from 'vitest';
import { requireLease, runLeased } from '../../../server/jobs';
import { repoFactories } from './pg';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe.each(repoFactories)('DB-3: a lease is not re-entrant for its holder (%s)', (_label, make) => {
  it('a daily job on an hourly timer runs once a day, on one instance', async () => {
    const repo = await make();
    const runs: string[] = [];
    for (let h = 0; h < 48; h++) {
      for (const holder of ['a', 'b']) await runLeased(repo, holder, h * HOUR, 'dormant-accounts', DAY, async () => void runs.push(`${holder}@${h}`), () => h * HOUR);
    }
    expect(runs).toEqual(['a@0', 'a@24']);
  });

  it('a run still going at its next tick is not started again beside itself', async () => {
    const repo = await make();
    let t = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    let runs = 0;
    const job = () =>
      runLeased(repo, 'a', t, 'reminders', 5 * 60_000, async (held) => {
        runs++;
        await gate;
        await requireLease(held);
      }, () => t);
    const first = job();
    t += 5 * 60_000; // the next tick, while the first run still waits (its lease has lapsed meanwhile)
    expect(await job()).toBe(false);
    release();
    expect(await first).toBe(true);
    expect(runs).toBe(1);
  });

  it('a long run renews its lease, so another instance does not start beside it, and the next tick still runs', async () => {
    const repo = await make();
    let t = 0;
    const every = 5 * 60_000;
    let other: boolean | null = null;
    const ran = await runLeased(repo, 'a', t, 'reminders', every, async (held) => {
      for (let i = 0; i < 6; i++) {
        t += 60_000;
        await requireLease(held);
      }
      other = await runLeased(repo, 'b', t, 'reminders', every, async () => undefined, () => t);
    }, () => t);
    expect(ran).toBe(true);
    expect(other).toBe(false);
    // A short run's renewals do not push the lease past the next tick of the schedule.
    let u = 60 * 60_000;
    expect(await runLeased(repo, 'a', u, 'hourly', HOUR, async (held) => {
      u += 5 * 60_000;
      await requireLease(held);
    }, () => u)).toBe(true);
    expect(await runLeased(repo, 'a', 2 * HOUR, 'hourly', HOUR, async () => undefined, () => 2 * HOUR)).toBe(true);
  });
});
