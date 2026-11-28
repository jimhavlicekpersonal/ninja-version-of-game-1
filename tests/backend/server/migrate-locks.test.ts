/**
 * Blueprint 2026-11-27 DB-4: the migration runner set no lock_timeout. An `ALTER TABLE` waiting behind a long reader
 * (the nightly dump) made every later query on the table queue behind it, until the reader ended. Now a migration
 * statement waits at most `lockTimeoutMs` for its lock, rolls back, and tries again a few times; other queries keep
 * running meanwhile. Postgres only (TEST_DATABASE_URL).
 */
import { describe, expect, it } from 'vitest';
import { loadMigrations, runMigrations } from '../../../server/migrate';
import { freshPgPool, hasPg } from './pg';

describe.skipIf(!hasPg)(
  'DB-4: migrations give up on a table lock instead of stalling the table (Postgres)',
  () => {
    it('a point read is not blocked behind a waiting ALTER, and the migration applies once the reader ends', async () => {
      const pool = await freshPgPool();
      await pool.query('create table things (id text primary key)');
      await pool.query(`insert into things values ('a')`);
      const reader = await pool.connect();
      let released = false;
      const end = async () => {
        if (released) return;
        released = true;
        await reader.query('commit');
        reader.release();
      };
      try {
        await reader.query('begin');
        await reader.query('select count(*) from things'); // holds ACCESS SHARE until it ends, like pg_dump

        const files = loadMigrations({
          './0001_add.sql': 'alter table things add column x int;',
        });
        const logs: string[] = [];
        const run = runMigrations(
          pool,
          files,
          () => 1,
          (m) => void logs.push(m),
          async (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 20))),
          { lockTimeoutMs: 150, lockRetries: 3, retryDelayMs: 0 },
        );
        // While the migration waits for its lock, an ordinary read on the table answers (it would queue behind the ALTER).
        const point = await pool.connect();
        try {
          await new Promise((r) => setTimeout(r, 50));
          await point.query(`set statement_timeout = 2000`);
          const r = await point.query(`select id from things where id = 'a'`);
          expect(r.rows).toEqual([{ id: 'a' }]);
        } finally {
          point.release();
        }
        await expect(run).rejects.toThrow(/no table lock after 4 tries/);
        expect(logs.filter((l) => l.includes('waited 150 ms'))).toHaveLength(3);
        expect(
          Number(
            (await pool.query('select count(*) as n from schema_migrations'))
              .rows[0].n,
          ),
        ).toBe(0);

        await end();
        expect(
          await runMigrations(
            pool,
            files,
            () => 1,
            () => {},
            async () => {},
            { lockTimeoutMs: 150, lockRetries: 0 },
          ),
        ).toEqual(['0001_add']);
        expect(
          (await pool.query('show lock_timeout')).rows[0].lock_timeout,
        ).toBe('0');
      } finally {
        await end();
      }
    });
  },
);
