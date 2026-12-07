/**
 * Release audit 2026-12-06 R10-4: the wreck chain's share of the loot (rules 10, `raids.chain`) had no test on the
 * paths that pay it. Here a server-held attacker raids a server-held defender: the chain counted is the server's own
 * re-simulation (a `bestChain` the client adds to its report is ignored), and the settled record's carry includes
 * the chain's multiplier. With `chainMultiplier` taken out of `raidCarry`, the carry check fails.
 *
 * The chain steps are lowered to one wreck so that any raid that breaks a building reaches the step; the server's
 * combat data (and so the re-simulation) is unchanged by `raids.chain`.
 */
import { describe, expect, it } from 'vitest';
import { defaultData } from '../../../src/gameplay/sim/data';
import { armyDiversity, chainMultiplier, diversityShare, trainableRoles } from '../../../src/gameplay/sim/carry';
import { deserialize } from '../../../src/gameplay/sim/save';
import type { GameData } from '../../../src/gameplay/sim/types';
import { emulator, placeCollector, placeType } from './economyHarness';
import { rush, startSeed, world } from './harness';

const BONUS = 0.06;
const data: GameData = { ...defaultData, raids: { ...defaultData.raids, chain: { steps: [{ count: 1, bonus: BONUS }] } } };

describe('the server pays the wreck chain from its own re-simulation (R10-4)', () => {
  async function scene() {
    const w = world({ data });
    const ann = await w.player('Ann');
    const dot = await w.player('Dot');
    const annGame = emulator((await ann.startVillage()).file, w.data);
    const dotGame = emulator((await dot.startVillage()).file, w.data);
    placeType(annGame, w.data, 'burrow_barracks', w.now());
    placeType(annGame, w.data, 'army_camp', w.now());
    placeCollector(dotGame, w.data, w.now(), 'acorns');
    placeCollector(dotGame, w.data, w.now(), 'dew');
    w.advance(60_000);
    expect(annGame.do({ type: 'train', troop: 'hedgehog_roller', count: 10 }, w.now())).toMatchObject({ ok: true });
    expect((await ann.sendCommands(annGame.batch())).corrections).toBeUndefined();
    expect((await dot.sendCommands(dotGame.batch())).corrections).toBeUndefined();
    w.pastShields();
    expect(annGame.do({ type: 'scout', paid: false }, w.now())).toMatchObject({ ok: true });
    expect((await ann.sendCommands(annGame.batch())).corrections).toBeUndefined();
    return { w, ann };
  }

  it('a client-claimed chain is ignored; the settled carry includes the chain the server counted', async () => {
    const { w, ann } = await scene();
    const m = (await ann.match())!;
    expect(m.opponent).toMatchObject({ name: 'Dot', kind: 'player' });
    const seed = await startSeed(ann, m.ticket);
    const r = await ann.submitAttack({ ticket: m.ticket, seed, ...rush(10), bestChain: 99 } as never);
    expect(r.result.stars + r.result.destruction).toBeGreaterThan(0);
    const serverChain = r.result.bestChain ?? 0;
    expect(serverChain).toBeLessThan(99);
    expect(serverChain).toBeGreaterThanOrEqual(1);
    const village = deserialize((await ann.getVillage())!.file, w.data);
    const rec = village.battleLog.find((x) => x.ticket === m.ticket)!;
    expect(rec.settlement).toBe('confirmed');
    expect(rec.result.bestChain).toBe(serverChain);
    const diversity = diversityShare(armyDiversity(rec.result.used, rec.setup, w.data), w.data, trainableRoles(village, w.data));
    expect(chainMultiplier(serverChain, w.data)).toBeCloseTo(1 + BONUS, 10);
    // The carry is diversity x chain (no stake, no contract met by a lone Shinobi raid on a player).
    expect(rec.carry ?? 1).toBeCloseTo(diversity * (1 + BONUS), 9);
  });
});

describe('an answer without bestChain (R10-2)', () => {
  it('rules 9 and older, or an older server: the game settles with no chain share and keeps no chainGain', async () => {
    const { applyCommand } = await import('../../../src/gameplay/sim/village');
    const { newGame } = await import('../../gameplay/sim/helpers');
    const { state } = newGame();
    state.resources.acorns = 0;
    const result = { stars: 2, destruction: 70, loot: { acorns: 1000 }, used: { hedgehog_roller: 10 }, hash: 'h', hallDestroyed: false, ticks: 900, endReason: 'time' };
    const pending = { id: 'r1', kind: 'attack', at: 1, opponentName: 'x', setup: { seed: 1, base: { name: 'b', hallLevel: 5, buildings: [] }, army: {}, levels: {} }, deployments: [], result, trophies: 0, banked: {}, ticket: 't1', settlement: 'pending' };
    const out = applyCommand({ ...state, battleLog: [pending] } as never, { type: 'settleOnlineAttack', ticket: 't1', result: result as never, trophies: 3 }, 100_000, data);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const rec = out.state.battleLog.at(-1)!;
    expect(rec.settlement).toBe('confirmed');
    expect(rec.result.bestChain).toBeUndefined();
    expect(rec.chainGain).toBeUndefined();
    expect(rec.carry ?? 1).toBeCloseTo(diversityShare(armyDiversity(rec.result.used, rec.setup, data), data, trainableRoles(out.state, data)), 9);
  });
});
