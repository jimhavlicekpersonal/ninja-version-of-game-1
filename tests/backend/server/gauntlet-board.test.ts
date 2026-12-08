/**
 * REQ-B (P5-02, 2026-12-08): the Gauntlet board. Friends and Gang mates with a server-held result on the running
 * Gauntlet, best first; device-held villages and blocked players are left out; only a running Gauntlet's key.
 */
import { describe, expect, it } from 'vitest';
import { activeGoalEvents } from '../../../src/gameplay/sim/goalEvents';
import { deserialize, serialize } from '../../../src/gameplay/sim/save';
import { defaultData } from '../../../src/gameplay/sim/data';
import type { Repo } from '../../../server/repo';
import { world } from './harness';
import { repoFactories } from './pg';

const HOUR = 3_600_000;

/** A time inside a running Gauntlet (the 28-day loop has one every week). */
function gauntletTime(): { at: number; key: string } {
  for (let t = Date.UTC(2026, 3, 6, 12); ; t += HOUR) {
    const g = activeGoalEvents(t, defaultData).find((e) => e.goal.kind === 'gauntlet');
    if (g) return { at: t + HOUR, key: g.key };
  }
}

async function setResult(repo: Repo, playerId: string, key: string, best: number, bestDestruction: number) {
  const row = (await repo.getVillage(playerId))!;
  const s = deserialize(row.file, defaultData);
  s.goalEvents = [...s.goalEvents.filter((g) => g.key !== key), { key, best, bestDestruction, claimed: [] }];
  expect(await repo.saveVillage({ ...row, file: serialize(s, row.at), revision: row.revision + 1 }, row.revision, [], [])).toBe(true);
}

for (const [label, makeRepo] of repoFactories) {
  describe(`Gauntlet board (${label})`, () => {
    it('friends and Gang mates on the server, best first; device villages, blocked players and others left out', async () => {
      const { at, key } = gauntletTime();
      const w = world({ repo: await makeRepo(), start: at });
      const me = await w.player('Ann');
      const [bo, cy, dee, eve, fay] = [await w.player('Bo'), await w.player('Cy'), await w.player('Dee'), await w.player('Eve'), await w.player('Fay')];
      for (const p of [me, bo, cy, eve, fay]) await p.startVillage();
      // Bo, Dee (device village) and Eve are friends; Cy is a Gang mate; Fay is a stranger.
      for (const f of [bo, dee, eve]) {
        const r = await me.sendFriendRequest({ playerId: f.id });
        await f.answerFriendRequest(r.request!.id, true);
      }
      const r = await me.sendFriendRequest({ playerId: cy.id });
      await cy.answerFriendRequest(r.request!.id, true);
      await me.createSquad('Night Owls');
      await me.squadInvite(cy.id);
      const inv = (await cy.squad()).invites[0];
      await cy.answerSquadInvite(inv.id, true);
      expect((await w.repo.squadOf(cy.id))?.squadId).toBe((await w.repo.squadOf(me.id))?.squadId);
      await me.unfriend(cy.id); // Cy stays as a Gang mate only
      await setResult(w.repo, me.id, key, 1, 55);
      await setResult(w.repo, bo.id, key, 3, 100);
      await setResult(w.repo, cy.id, key, 2, 80);
      await setResult(w.repo, fay.id, key, 3, 100);
      const board = await me.gauntletBoard(key);
      expect(board.held).toBe(true);
      expect(board.entries.map((e) => [e.name, e.stars, e.destruction, e.me])).toEqual([
        ['Bo', 3, 100, false],
        ['Cy', 2, 80, false],
        ['Ann', 1, 55, true],
      ]);
      expect(board.entries.every((e) => e.keep >= 1)).toBe(true);
      // Eve (no result) and Dee (device village) are not listed; a block removes Bo.
      await me.block(bo.id);
      w.advance(60_000); // past the per-instance cache
      expect((await me.gauntletBoard(key)).entries.map((e) => e.name)).not.toContain('Bo');
      // Not a running Gauntlet: 404.
      await expect(me.gauntletBoard('nope')).rejects.toMatchObject({ status: 404 });
      // A device village sees its friends, but its own result is not on the board.
      const devBoard = await dee.gauntletBoard(key);
      expect(devBoard.held).toBe(false);
      expect(devBoard.entries.some((e) => e.me)).toBe(false);
    });
  });
}
