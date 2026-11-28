/**
 * Blueprint 2026-11-27 DB-7: the statistics rollup's watermark is a transaction id of the database that wrote it. A
 * logical restore (pg_dump into a new cluster) starts transaction ids near zero again, so the hourly rollup read
 * nothing "newer" until the new cluster had used as many ids as the old: D1/D7/D30 stopped moving with no error.
 * Now a watermark at or above the current horizon (impossible on the database that set it) is reset to zero;
 * summaries are rebuilt from all of an id's events, so reading again is harmless.
 * Memory always; Postgres with TEST_DATABASE_URL.
 */
import { describe, expect, it } from 'vitest';
import { WATERMARK } from '../../../server/core/statsLocal';
import { repoFactories } from './pg';
import { world } from './harness';

const ID_A = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const HOUR = 3_600_000;

describe.each(repoFactories)('DB-7: the statistics rollup after a restore (%s)', (_label, make) => {
  it('a watermark from the old database is reset, and new events are summarized', async () => {
    const T0 = Date.UTC(2026, 10, 1, 10);
    const w = world({ repo: await make(), start: T0 });
    await w.core.postStats({ install: ID_A, build: 't', events: [{ name: 'session_start', at: T0, props: {} }] });
    w.advance(HOUR);
    expect((await w.core.rollupStats()).installs).toBe(1);
    // As a restore leaves it: the old cluster's watermark, far above this cluster's transaction ids.
    await w.repo.setWatermark(WATERMARK, (await w.repo.statsHorizon()) + 5_000_000);
    await w.core.postStats({ install: ID_B, build: 't', events: [{ name: 'session_start', at: w.now(), props: {} }] });
    w.advance(HOUR);
    expect((await w.core.rollupStats()).installs).toBeGreaterThanOrEqual(1);
    expect((await w.repo.installSummaries('utc', 0, 100_000)).map((s) => s.install).sort()).toEqual([ID_A, ID_B].sort());
    expect(await w.repo.getWatermark(WATERMARK)).toBeLessThan(await w.repo.statsHorizon());
  });
});
