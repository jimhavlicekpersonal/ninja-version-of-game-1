/**
 * Blueprint 2026-11-27 DB-10: Gang War reminders read only the 500 wars ending soonest (`activeWars(t, 500)`), from a
 * table with no index on `ends_at`, so with more wars running "battle day begins" was pushed hours late. Now the job
 * asks for the wars whose reminder is due, page by page (migration 0050 indexes `ends_at`).
 * Memory always; Postgres with TEST_DATABASE_URL.
 */
import { describe, expect, it } from 'vitest';
import type { GangWar } from '../../../server/repo';
import { repoFactories } from './pg';
import { world } from './harness';

const HOUR = 3_600_000;

describe.each(repoFactories)('DB-10: Gang War reminders (%s)', (_label, make) => {
  it('every war whose reminder is due gets it, however many wars end sooner', async () => {
    const w = world({ repo: await make() });
    const t = w.now();
    const side = (squadId: string) => ({ squadId, name: squadId, bot: true, botSeed: 1, roster: [] });
    const war = (id: string, prepEndsAt: number, endsAt: number): GangWar => ({ id, createdAt: t - HOUR, prepEndsAt, endsAt, size: 5, rated: false, a: side(`${id}a`), b: side(`${id}b`) });
    // 600 wars still in preparation, all ending sooner than the ones that are due.
    for (let i = 0; i < 600; i++) await w.repo.createWar(war(`prep-${i}`, t + 10 * HOUR, t + 20 * HOUR + i));
    for (let i = 0; i < 7; i++) await w.repo.createWar(war(`due-${i}`, t - HOUR, t + 40 * HOUR + i));
    // An ended war is never reminded.
    await w.repo.createWar(war('over', t - 30 * HOUR, t - HOUR));
    expect(await w.core.gangWarReminders()).toBe(7);
    for (let i = 0; i < 7; i++) expect((await w.repo.getWar(`due-${i}`))!.notified).toEqual({ battle: true });
    expect((await w.repo.getWar('prep-0'))!.notified ?? {}).toEqual({});
    expect(await w.core.gangWarReminders()).toBe(0);
    // Two hours before its end, a war gets its "2 hours left" reminder (and the battle one if it was missed).
    w.advance(20 * HOUR - 90 * 60_000);
    expect(await w.core.gangWarReminders()).toBe(600 * 2);
  });
});
