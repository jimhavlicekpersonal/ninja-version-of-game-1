/**
 * Blueprint 2026-11-27 DB-9: Alliance War pairings, Gang Wars (both with full rosters and bases) and their attack,
 * relay and claim rows were never pruned (the growth behind DB-1), name holds stayed after they ended (the privacy
 * notes say an old name is held 35 days), and an Alliance whose last member left stayed with its chat. Retention now
 * removes finished wars and pairings with their rows after WAR_RETENTION_DAYS, expired name holds, and empty
 * Alliances (after their last pairing has gone). Memory always; Postgres with TEST_DATABASE_URL.
 */
import { describe, expect, it } from 'vitest';
import { dbOf } from '../../../server/stores/pg/base';
import { MemoryRepo, type GangWar, type Repo } from '../../../server/repo';
import { WAR_RETENTION_DAYS } from '../../../server/core/retention';
import { raidWeek } from '../../../src/gameplay/sim/social/groveRaid';
import { repoFactories } from './pg';
import { world } from './harness';

const DAY = 24 * 3_600_000;

/** Rows in a table (memory: the matching array or map). */
async function count(repo: Repo, table: string): Promise<number> {
  if (repo instanceof MemoryRepo) {
    const m = repo as unknown as Record<string, unknown[] | Map<string, unknown>>;
    const field = { raid_pairings: 'pairings', raid_attacks: 'raidAttackRows', raid_claims: 'claims', squad_wars: 'warRows', squad_war_attacks: 'warAttackRows', squad_war_relays: 'relayRows', squad_war_claims: 'gangClaimRows', name_holds: 'nameHolds', groves: 'groves', grove_chat: 'chatRows' }[table]!;
    const v = m[field]!;
    return Array.isArray(v) ? v.length : v.size;
  }
  return Number((await dbOf(repo).query(`select count(*)::int as n from ${table}`)).rows[0].n);
}

describe.each(repoFactories)('DB-9: retention of wars, pairings, name holds and empty Alliances (%s)', (_label, make) => {
  it('removes what is past its period and keeps the rest', async () => {
    const repo = await make();
    const w = world({ repo });
    const t = w.now();
    const old = t - (WAR_RETENTION_DAYS + 7) * DAY;
    const oldWeek = raidWeek(old, w.data);
    const newWeek = raidWeek(t, w.data);
    expect(newWeek - oldWeek).toBeGreaterThan(WAR_RETENTION_DAYS / 7);
    // Alliance War pairings with an attack and a claim, an old and a current one.
    for (const [week, at] of [[oldWeek, old], [newWeek, t]] as const) {
      await repo.createPairings([{ week, groveId: `g${week}`, opponentGroveId: null, opponentName: 'Bot', botSeed: 1, roster: [], ourSize: 1, ourHall: 3, createdAt: at }]);
      await repo.addRaidAttack({ id: `ra${week}`, week, groveId: `g${week}`, attackerId: 'p1', target: 0, stars: 1, destruction: 50, at });
      await repo.addClaim({ week, playerId: 'p1', groveId: `g${week}`, outcome: 'win', at });
    }
    // Gang Wars: one ended long ago (rated), one ended long ago but never rated (two real Gangs: kept for its rating), one running.
    const side = (squadId: string | null) => ({ squadId, name: 'x', bot: squadId === null, botSeed: 1, roster: [] });
    const war = (id: string, endsAt: number, b: string | null): GangWar => ({ id, createdAt: endsAt - 2 * DAY, prepEndsAt: endsAt - DAY, endsAt, size: 5, rated: false, a: side('sa'), b: side(b) });
    await repo.createWar(war('w-old', old, null));
    await repo.createWar(war('w-unrated', old, 'sb'));
    await repo.createWar(war('w-now', t + DAY, null));
    for (const id of ['w-old', 'w-unrated', 'w-now']) {
      await repo.addWarAttack({ id: `${id}-1`, warId: id, side: 'a', attackerId: 'p1', target: 0, relay: false, stars: 1, destruction: 40, at: t, counts: true });
      await repo.putRelay({ warId: id, side: 'a', target: 0, damage: {}, stars: 0, destruction: 0, strikes: 1, lastBy: 'p1', holder: null, holdUntil: 0 });
      await repo.addGangClaim(id, 'p1', 'win', t);
    }
    // Name holds: one ended, one still running.
    await repo.holdName('oldname', 'p1', t - DAY);
    await repo.holdName('keptname', 'p1', t + DAY);
    // Alliances: empty and old, empty but founded today, and one with a member.
    await repo.createGrove({ id: 'empty-old', name: 'Gone', color: 'red', createdAt: old });
    await repo.addChat({ id: 'c1', groveId: 'empty-old', at: old, playerId: null, name: '', text: 'A member left the Alliance.', kind: 'system' });
    await repo.createGrove({ id: 'empty-new', name: 'Fresh', color: 'red', createdAt: t });
    const ann = await w.player('Ann');
    await repo.createGrove({ id: 'full', name: 'Full', color: 'red', createdAt: old });
    await repo.addMember({ groveId: 'full', playerId: ann.id, role: 'Leader', joinedAt: old, xp: 0 });

    const r = await w.core.prune();
    expect(r).toMatchObject({ raidPairings: 1, squadWars: 1, nameHolds: 1, groves: 1 });
    expect(await repo.getPairing(oldWeek, `g${oldWeek}`)).toBeNull();
    expect(await repo.getPairing(newWeek, `g${newWeek}`)).not.toBeNull();
    expect(await repo.raidAttacks(oldWeek, `g${oldWeek}`)).toEqual([]);
    expect(await repo.raidAttacks(newWeek, `g${newWeek}`)).toHaveLength(1);
    expect(await repo.getClaim(oldWeek, 'p1')).toBeNull();
    expect(await repo.getClaim(newWeek, 'p1')).not.toBeNull();
    expect(await repo.getWar('w-old')).toBeNull();
    expect(await repo.getWar('w-unrated')).not.toBeNull();
    expect(await repo.getWar('w-now')).not.toBeNull();
    expect(await repo.warAttacks('w-old')).toEqual([]);
    expect(await repo.getRelay('w-old', 'a', 0)).toBeNull();
    expect(await repo.gangClaimed('w-old', 'p1')).toBe(false);
    expect(await repo.gangClaimed('w-now', 'p1')).toBe(true);
    expect(await count(repo, 'squad_war_attacks')).toBe(2);
    expect(await count(repo, 'squad_war_relays')).toBe(2);
    expect(await count(repo, 'name_holds')).toBe(1);
    expect(await repo.getGrove('empty-old')).toBeNull();
    expect(await repo.getGrove('empty-new')).not.toBeNull();
    expect(await repo.getGrove('full')).not.toBeNull();
    expect(await count(repo, 'grove_chat')).toBe(0);
    // Idempotent.
    expect(await w.core.prune()).toMatchObject({ raidPairings: 0, squadWars: 0, nameHolds: 0, groves: 0 });
  });
});
