/**
 * Money audit 2026-12-08 M-28 (C-11): a player whose game is not fully online (terms not accepted, an outage, an
 * outdated build) is told why they cannot buy and what to do, instead of "Connect to the internet to buy", and the
 * terms of service can be accepted inside the purchase flow (owner answer to the proposal's question).
 */
import { describe, expect, it } from 'vitest';
import { InProcessServerAdapter } from '../../../server/inProcess';
import { Connection, type GameLink, type KeyValue } from '../../../src/backend/net/connection';
import { ServerError } from '../../../src/backend/net/ports';
import { NEWER_VILLAGE_MESSAGE } from '../../../src/backend/net/versionCheck';
import { applyCommand, createNewVillage, type Command } from '../../../src/gameplay/sim/village';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { world } from '../server/harness';

function memoryKv(): KeyValue {
  const map = new Map<string, string>();
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void (v === null ? map.delete(k) : map.set(k, v)) };
}

function setup() {
  const w = world({ shared: { payments: { apple: {} as never, google: null } } as never });
  const state = createNewVillage(w.now(), w.data);
  const game: GameLink & { state: VillageState } = {
    data: w.data,
    state,
    now: () => w.now(),
    dispatch(cmd: Command) {
      const r = applyCommand(game.state, cmd, game.now(), w.data);
      if (r.ok) game.state = r.state;
      return r;
    },
  };
  const conn = new Connection({ game, builtInUrl: 'test.server', kv: memoryKv(), makePort: () => new InProcessServerAdapter(w.core), log: () => undefined });
  conn.ageGate = async () => 'adult';
  return { w, conn };
}

const intent = (conn: Connection) => conn.purchaseVerifier('apple')!.intent('apple', 'moonstones_0', false);

describe('C-11: buying when the game is not fully online', () => {
  it('terms put off at the first connection are offered again inside the purchase, and the purchase goes on', async () => {
    const { conn } = setup();
    let accepted = false;
    let asked = 0;
    let answer = false;
    conn.terms = { version: '2027-01-15', accepted: () => accepted, ask: async () => (asked++, (accepted = answer)) };
    await conn.sync();
    expect(conn.status).toBe('offline');
    expect(asked).toBe(1);
    // Declined again inside the purchase: told why and what to do, as a retryable error (nothing charged).
    const refused = await intent(conn).catch((e: unknown) => e);
    expect(asked).toBe(2);
    expect(refused).toBeInstanceOf(ServerError);
    expect((refused as ServerError).message).toMatch(/terms of service/);
    expect((refused as ServerError).message).not.toBe('Connect to the internet to buy.');
    expect((refused as ServerError).retryable).toBe(true);
    // Accepted at the next Buy: online, and the intent is issued.
    answer = true;
    await expect(intent(conn)).resolves.toMatchObject({ accountToken: expect.any(String) });
    expect(asked).toBe(3);
    expect(conn.status).toBe('online');
  });

  it('delivering a paid receipt never pops the terms up: it waits for the next connection', async () => {
    const { conn } = setup();
    let asked = 0;
    conn.terms = { version: '2027-01-15', accepted: () => false, ask: async () => (asked++, false) };
    await conn.sync();
    const err = await conn.purchaseVerifier('apple')!.redeem({ store: 'apple', storeProductId: 'x', receipt: 'r', storeTransactionId: '1' }).catch((e: unknown) => e);
    expect(asked).toBe(1);
    expect((err as ServerError).retryable).toBe(true);
  });

  it('an outdated build, a suspension and an outage each say why and what to do', async () => {
    const { conn } = setup();
    await conn.sync();
    expect(conn.status).toBe('online');
    const set = (status: Connection['status'], why: string) => {
      conn.status = status;
      conn.lastError = why;
    };
    set('incompatible', NEWER_VILLAGE_MESSAGE);
    await expect(intent(conn)).rejects.toMatchObject({ message: NEWER_VILLAGE_MESSAGE });
    set('suspended', 'This account is suspended from online play until 1 Jan 2027.');
    await expect(intent(conn)).rejects.toMatchObject({ message: expect.stringMatching(/suspended/) });
    // An outage: one more try inside the purchase, then the connection's own reason.
    set('offline', 'No internet connection.');
    (conn as unknown as { port: unknown }).port = new Proxy({}, { get: (_t, p) => (p === 'then' ? undefined : p === 'hasIdentity' ? () => true : () => Promise.reject(new ServerError(0, 'network', 'No internet connection.'))) });
    await expect(intent(conn)).rejects.toMatchObject({ message: 'No internet connection.', retryable: true });
  });
});
