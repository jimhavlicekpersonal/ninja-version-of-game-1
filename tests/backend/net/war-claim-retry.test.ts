/**
 * Exploit audit 2026-12-20 EXP-08: a war settles once its reports can no longer arrive (the end plus 11 minutes), and
 * the server answers an earlier claim with 409 `raid_not_ended`. The game's automatic chest claims ask again at a later
 * sync instead of giving the chest up for the session (a 409 is otherwise not retryable).
 */
import { describe, expect, it } from 'vitest';
import { Connection, type GameLink, type KeyValue } from '../../../src/backend/net/connection';
import { ServerError, type ServerPort } from '../../../src/backend/net/ports';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { applyCommand, createNewVillage, type Command } from '../../../src/gameplay/sim/village';

const T0 = Date.UTC(2026, 11, 21, 12);

function memoryKv(): KeyValue {
  const map = new Map<string, string>();
  return { get: (k) => map.get(k) ?? null, set: (k, v) => (v === null ? map.delete(k) : map.set(k, v)) };
}

function game(): GameLink & { state: VillageState; seen: Command[] } {
  const g = {
    data,
    state: createNewVillage(T0, data),
    seen: [] as Command[],
    now: () => T0,
    dispatch(cmd: Command) {
      g.seen.push(cmd);
      const r = applyCommand(g.state, cmd, T0, data);
      if (r.ok) g.state = r.state;
      return r;
    },
  };
  return g;
}

/** The two claim loops, called directly (they run at every sync). */
type Claims = { server: { features: string[] }; player: { groveId: string }; claimGangChests(p: ServerPort): Promise<void>; claimChests(p: ServerPort): Promise<void> };

describe('EXP-08: a claim before the war settles is asked again later', () => {
  it('Gang War and Alliance War chests', async () => {
    let settled = false;
    const notYet = () => new ServerError(409, 'raid_not_ended', 'That war has not ended yet.');
    let gangAsks = 0;
    let raidAsks = 0;
    const port = {
      gangWar: async () => ({ recent: [{ id: 'war-1' }] }),
      gangWarClaim: async (id: string) => {
        gangAsks++;
        if (!settled) throw notYet();
        return { warId: id, outcome: 'win' };
      },
      raid: async () => ({ chests: [{ week: 7 }] }),
      claimRaid: async () => {
        raidAsks++;
        if (!settled) throw notYet();
        return { outcome: 'win', ours: 3, theirs: 1 };
      },
    } as unknown as ServerPort;
    const g = game();
    const conn = new Connection({ game: g, builtInUrl: 'test.server', kv: memoryKv(), makePort: () => port, log: () => undefined });
    const c = conn as unknown as Claims;
    c.server = { features: ['gang-wars'] };
    c.player = { groveId: 'g1' };

    await c.claimGangChests(port);
    await c.claimChests(port);
    expect(g.seen.filter((x) => x.type === 'claimGangChest' || x.type === 'claimRaidChest')).toEqual([]);

    settled = true;
    await c.claimGangChests(port);
    await c.claimChests(port);
    expect(gangAsks).toBe(2);
    expect(raidAsks).toBe(2);
    expect(g.seen.map((x) => x.type)).toEqual(expect.arrayContaining(['claimGangChest', 'claimRaidChest']));
  });
});
