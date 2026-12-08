/**
 * Blueprint 2026-11-27 DB-7: the statistics rollup's watermark is a transaction id of the database that wrote it. A
 * logical restore (pg_dump into a new cluster) starts transaction ids near zero again, so the hourly rollup read
 * nothing "newer" until the new cluster had used as many ids as the old: D1/D7/D30 stopped moving with no error.
 * Now a watermark at or above the current horizon (impossible on the database that set it) is reset to zero;
 * summaries are rebuilt from all of an id's events, so reading again is harmless.
 * Memory always; Postgres with TEST_DATABASE_URL.
 *
 * Money audit 2026-12-08 M-04 (C-09): the Server release workflow was red here. The horizon is the oldest
 * transaction still running in the whole Postgres cluster (`pg_snapshot_xmin`), and CI runs the other test files
 * against the same server at the same time (each in its own schema, but transaction ids are cluster-wide). Any of
 * their transactions open while this test rolled up kept the horizon at or below this test's own events, so the
 * rollup rightly left them for the next run and the single-shot assertions failed, depending on what else ran
 * then. The test now rolls up until its events are below the horizon (as the hourly job does), with a deadline.
 */
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { WATERMARK } from '../../../server/core/statsLocal';
import { freshPgRepo, hasPg, repoFactories } from './pg';
import { world } from './harness';

const ID_A = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const HOUR = 3_600_000;

/** Roll up until these ids are summarized: another transaction in the cluster may hold the horizon back a moment. */
async function rollUpUntil(w: ReturnType<typeof world>, ids: string[]): Promise<void> {
  const deadline = Date.now() + 20_000;
  for (;;) {
    await w.core.rollupStats();
    const have = (await w.repo.installSummaries('utc', 0, 100_000)).map((s) => s.install);
    if (ids.every((id) => have.includes(id)) || Date.now() > deadline) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe.each(repoFactories)('DB-7: the statistics rollup after a restore (%s)', (_label, make) => {
  it('a watermark from the old database is reset, and new events are summarized', { timeout: 60_000 }, async () => {
    const T0 = Date.UTC(2026, 10, 1, 10);
    const w = world({ repo: await make(), start: T0 });
    await w.core.postStats({ install: ID_A, build: 't', events: [{ name: 'session_start', at: T0, props: {} }] });
    w.advance(HOUR);
    await rollUpUntil(w, [ID_A]);
    expect((await w.repo.installSummaries('utc', 0, 100_000)).map((s) => s.install)).toEqual([ID_A]);
    // As a restore leaves it: the old cluster's watermark, far above this cluster's transaction ids.
    await w.repo.setWatermark(WATERMARK, (await w.repo.statsHorizon()) + 5_000_000);
    await w.core.postStats({ install: ID_B, build: 't', events: [{ name: 'session_start', at: w.now(), props: {} }] });
    w.advance(HOUR);
    await rollUpUntil(w, [ID_A, ID_B]);
    expect((await w.repo.installSummaries('utc', 0, 100_000)).map((s) => s.install).sort()).toEqual([ID_A, ID_B].sort());
    expect(await w.repo.getWatermark(WATERMARK)).toBeLessThan(await w.repo.statsHorizon());
  });
});

describe.runIf(hasPg)('C-09: another transaction in the cluster holds the horizon back (postgres)', () => {
  it('the rollup waits for it and loses nothing', { timeout: 60_000 }, async () => {
    const T0 = Date.UTC(2026, 10, 1, 10);
    const w = world({ repo: await freshPgRepo(), start: T0 });
    // What a parallel test file (another schema, same server) does: a transaction that stays open a moment.
    const other = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await other.connect();
    try {
      await other.query('begin');
      await other.query('select pg_current_xact_id()');
      await w.core.postStats({ install: ID_A, build: 't', events: [{ name: 'session_start', at: T0, props: {} }] });
      w.advance(HOUR);
      // The single-shot assertion the release workflow tripped on: nothing is summarized yet, rightly.
      expect((await w.core.rollupStats()).installs).toBe(0);
      await other.query('commit');
      await rollUpUntil(w, [ID_A]);
      expect((await w.repo.installSummaries('utc', 0, 100_000)).map((s) => s.install)).toEqual([ID_A]);
    } finally {
      await other.end();
    }
  });
});
