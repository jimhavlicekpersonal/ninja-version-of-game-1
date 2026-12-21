/**
 * Exploit audit 2026-12-20, EXP-11 (belt and braces): a village carrying the testing sandbox's mark never goes online
 * from the real game, however it got there (a save code loaded before Settings refused one, an old backup). It keeps
 * playing on the device, and online play comes back once the game holds another village.
 */
import { describe, expect, it } from 'vitest';
import { InProcessServerAdapter } from '../../../server/inProcess';
import { Connection, type GameLink, type KeyValue } from '../../../src/backend/net/connection';
import { applyCommand, createNewVillage, type Command } from '../../../src/gameplay/sim/village';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { world } from '../server/harness';

function memoryKv(): KeyValue {
  const map = new Map<string, string>();
  return { get: (k) => map.get(k) ?? null, set: (k, v) => (v === null ? map.delete(k) : map.set(k, v)) };
}

function game(w: ReturnType<typeof world>, state: VillageState): GameLink & { state: VillageState } {
  const g = {
    data: w.data,
    state,
    now: () => w.now(),
    dispatch(cmd: Command) {
      const r = applyCommand(g.state, cmd, g.now(), w.data);
      if (r.ok) g.state = r.state;
      return r;
    },
  };
  return g;
}

describe('EXP-11: a sandbox-marked village stays offline in the real game', () => {
  it('sends nothing (not even hello) while the village carries the mark, keeps it playable, and goes online once another village is loaded', async () => {
    const w = world();
    const marked = createNewVillage(w.now(), w.data);
    marked.flags = { ...marked.flags, sandbox: true };
    const g = game(w, marked);
    const port = new InProcessServerAdapter(w.core);
    let hellos = 0;
    const hello = port.hello.bind(port);
    port.hello = async () => (hellos++, hello());
    const conn = new Connection({ game: g, builtInUrl: 'test.server', kv: memoryKv(), makePort: () => port, log: () => undefined });
    await conn.sync();
    expect(conn.status).toBe('offline');
    expect(conn.lastError).toMatch(/testing sandbox/);
    expect(hellos).toBe(0);
    expect(port.hasIdentity()).toBe(false);
    // Every later sync (timers, "Connect now") stops at the same place.
    await conn.sync();
    expect(hellos).toBe(0);
    // Another village (a real save code, a backup, a new village): online play works again.
    g.state = createNewVillage(w.now(), w.data);
    await conn.sync();
    expect(conn.status).toBe('online');
    expect(port.hasIdentity()).toBe(true);
  });
});
