/**
 * Blueprint 2026-11-27 DB-1: account deletion must find the player's rows by index, not by scanning all-time history
 * (tickets, chat, Alliance War pairings, Gang War rosters). Every statement `deletePlayer` sends is EXPLAINed with
 * sequential scans disabled: a plan that still holds a Seq Scan has no index it could use. The foreign keys onto
 * `players` (checked when the player row goes) each need an index that leads with their column.
 * Postgres only (TEST_DATABASE_URL); the memory store's deletion is covered by deletion-shared-rows.test.ts.
 */
import { afterAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { PgRepo } from '../../../server/pgRepo';
import { PromMetrics } from '../../../server/observability';
import { repoFactories } from './pg';
import { DELETED_PLAYER, type GangWar } from '../../../server/repo';
import { world } from './harness';

const url = process.env.TEST_DATABASE_URL;
const pools: pg.Pool[] = [];
afterAll(async () => {
  await Promise.all(pools.splice(0).map((p) => p.end()));
});

type Plan = { 'Node Type': string; 'Relation Name'?: string; 'Index Name'?: string; Plans?: Plan[] };
const seqScans = (p: Plan): string[] => [...(p['Node Type'] === 'Seq Scan' ? [p['Relation Name'] ?? '?'] : []), ...(p.Plans ?? []).flatMap(seqScans)];
const indexes = (p: Plan): string[] => [...(p['Index Name'] ? [p['Index Name']] : []), ...(p.Plans ?? []).flatMap(indexes)];

/** A pool on a fresh schema whose clients EXPLAIN every statement before running it while `capture.on`. */
async function explainingPool(): Promise<{ pool: pg.Pool; plans: { sql: string; seq: string[]; idx: string[] }[]; capture: { on: boolean } }> {
  const schema = `d_${process.pid}_${Date.now().toString(36)}`;
  const admin = new pg.Pool({ connectionString: url, max: 1 });
  await admin.query(`create schema ${schema}`);
  await admin.end();
  const pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema} -c enable_seqscan=off`, max: 4 });
  pools.push(pool);
  const plans: { sql: string; seq: string[]; idx: string[] }[] = [];
  const capture = { on: false };
  const wrap = <T extends { query: (...a: never[]) => unknown }>(target: T): T =>
    new Proxy(target, {
      get(t, k) {
        if (k === 'query') {
          return async (sql: unknown, vals?: unknown[]) => {
            if (capture.on && typeof sql === 'string' && /^\s*(delete|update|select|with|insert)\b/i.test(sql)) {
              const r = await (t as unknown as pg.Pool).query(`explain (format json) ${sql}`, vals);
              const plan = (r.rows[0] as { 'QUERY PLAN': { Plan: Plan }[] })['QUERY PLAN'][0]!.Plan;
              plans.push({ sql: sql.replace(/\s+/g, ' ').trim().slice(0, 120), seq: seqScans(plan), idx: indexes(plan) });
            }
            return (t as unknown as pg.Pool).query(sql as string, vals);
          };
        }
        const v = (t as Record<string | symbol, unknown>)[k];
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
      },
    });
  const wrapped = new Proxy(pool, {
    get(t, k) {
      if (k === 'connect') return async () => wrap(await t.connect());
      if (k === 'query') return wrap(t).query;
      const v = (t as unknown as Record<string | symbol, unknown>)[k];
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
  return { pool: wrapped, plans, capture };
}

describe.skipIf(!url)('DB-1: account deletion uses indexes (Postgres)', () => {
  it('no deletion statement needs a sequential scan, and every foreign key onto players is indexed', async () => {
    const { pool, plans, capture } = await explainingPool();
    const repo = new PgRepo(pool);
    await repo.migrate();
    const w = world({ repo });
    const ann = await w.player('Ann');
    capture.on = true;
    await repo.deletePlayer(ann.id, 'Ann', w.now());
    capture.on = false;
    expect(plans.length).toBeGreaterThan(40);
    expect(plans.filter((p) => p.seq.length)).toEqual([]);
    // Statements whose rows a plain index on the player id cannot find use the expression indexes of migration 0051.
    const uses = (start: string) => plans.filter((p) => p.sql.startsWith(start)).flatMap((p) => p.idx);
    expect(uses("delete from grove_chat where kind = 'system'")).toContain('grove_chat_system_text_idx');
    expect(uses('update grove_chat set text')).toContain('grove_chat_donation_tail_idx');
    expect(uses('update raid_pairings set roster')).toContain('raid_pairings_roster_ids_idx');
    expect(uses('update squad_wars set record')).toEqual(expect.arrayContaining(['squad_wars_a_roster_ids_idx', 'squad_wars_b_roster_ids_idx']));

    // A column the deletion filters on is the leading column of some index (a primary key on (week, player_id) is not).
    const lookedUp = [
      'tickets.attacker_id', 'tickets.defender_id', 'donations.from_id', 'donations.to_id', 'raid_attacks.attacker_id',
      'raid_claims.player_id', 'squad_war_attacks.attacker_id', 'squad_war_relays.last_by', 'squad_war_relays.holder',
      'squad_war_claims.player_id', 'name_holds.player_id', 'squad_invites.from_id', 'squad_invites.to_id', 'reports.reporter_id',
      'reports.target_id', 'grove_chat.player_id', 'attacks.attacker_id', 'attacks.defender_id', 'blocks.blocked_id',
    ];
    const leading = await pool.query(`
      select c.relname || '.' || a.attname as col from pg_index i
      join pg_class c on c.oid = i.indrelid join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
      where c.relnamespace = current_schema()::regnamespace and i.indpred is null`);
    const have = new Set(leading.rows.map((r) => String(r.col)));
    expect(lookedUp.filter((c) => !have.has(c))).toEqual([]);

    const fks = await pool.query(`
      select c.conrelid::regclass::text as tbl, a.attname as col
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.confrelid = 'players'::regclass and c.connamespace = current_schema()::regnamespace
        and not exists (
          select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1] and i.indpred is null)`);
    expect(fks.rows).toEqual([]);
  });
});

describe.each(repoFactories)('DB-1: Gang War rosters on both sides (%s)', (_label, make) => {
  it('keeps the entry and drops the player, on side a and side b', async () => {
    const repo = await make();
    const entry = (playerId: string, name: string) => ({ index: 0, name, hallLevel: 3, trophies: 0, playerId }) as never;
    const side = (squadId: string, roster: never[]) => ({ squadId, name: squadId, bot: false, botSeed: 0, roster });
    const war = (id: string, a: never[], b: never[]): GangWar => ({ id, createdAt: 1, prepEndsAt: 2, endsAt: 3, size: 1, rated: false, a: side('sa', a), b: side('sb', b) });
    await repo.createWar(war('w1', [entry('ann', 'Ann')], [entry('bo', 'Bo')]));
    await repo.createWar(war('w2', [entry('bo', 'Bo')], [entry('ann', 'Ann')]));
    await repo.deletePlayer('ann', 'Ann', 10);
    const w1 = (await repo.getWar('w1'))!;
    const w2 = (await repo.getWar('w2'))!;
    expect([w1.a.roster[0], w2.b.roster[0]]).toEqual([expect.objectContaining({ playerId: null, name: DELETED_PLAYER.name }), expect.objectContaining({ playerId: null, name: DELETED_PLAYER.name })]);
    expect([w1.b.roster[0], w2.a.roster[0]]).toEqual([expect.objectContaining({ playerId: 'bo', name: 'Bo' }), expect.objectContaining({ playerId: 'bo', name: 'Bo' })]);
  });
});

describe('DB-1: deletion metric', () => {
  it('counts each deletion and its duration', async () => {
    const metrics = new PromMetrics();
    const w = world({ shared: { metrics } as never });
    const p = await w.player('Bo');
    await p.deleteAccount();
    expect(metrics.value('tk_account_deletions_total', { result: 'ok' })).toBe(1);
    expect(metrics.render()).toMatch(/tk_account_deletion_ms_count 1/);
  });
});
