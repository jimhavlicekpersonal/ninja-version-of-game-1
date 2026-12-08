/**
 * Beast Mode 2026-11-21 SEC-14: deletion left the player's name in the bases of open tickets on them (and in
 * tickets.defender_name) and their id in Gang War strike and relay rows. Memory here; Postgres with TEST_DATABASE_URL.
 */
import { describe, expect, it } from 'vitest';
import { DELETED_PLAYER } from '../../../server/repo';
import { baseAt, world } from './harness';
import { repoFactories } from './pg';

for (const [label, makeRepo] of repoFactories) {
  describe(`SEC-14: deletion clears shared rows (${label})`, () => {
    it('an open ticket on a deleted defender keeps the base under the deleted name; Gang War rows lose the id', async () => {
      const w = world({ repo: await makeRepo() });
      const a = await w.player('Attacker Ann', baseAt(1));
      const d = await w.player('Defender Dee', baseAt(1, 77, 3000));
      const deeName = (await w.repo.getPlayer(d.id))!.name;
      w.pastShields();
      const m = (await a.match())!;
      await w.repo.addWarAttack({ id: 'wa1', warId: 'war1', side: 'a', attackerId: d.id, target: 0, relay: true, stars: 1, destruction: 40, at: w.now() });
      await w.repo.putRelay({ warId: 'war1', side: 'b', target: 0, damage: {}, stars: 1, destruction: 40, strikes: 1, lastBy: d.id, holder: d.id, holdUntil: w.now() + 1000 });
      expect((await w.repo.getTicket(m.ticket))!.defenderId).toBe(d.id);
      await w.repo.deletePlayer(d.id, deeName, w.now());
      const t = (await w.repo.getTicket(m.ticket))!;
      expect(t.defenderId).toBeNull();
      expect(t.defenderName).toBe(DELETED_PLAYER.name);
      expect(JSON.stringify(t.base)).not.toContain(deeName);
      expect(t.base.buildings.length).toBeGreaterThan(0);
      expect((await w.repo.warAttacks('war1')).map((x) => x.attackerId)).toEqual([DELETED_PLAYER.id]);
      const relay = (await w.repo.getRelay('war1', 'b', 0))!;
      expect([relay.lastBy, relay.holder]).toEqual([DELETED_PLAYER.id, null]);
    });

    it('release audit SEC-14 (2026-12-08): notices written under an earlier name go too; a staff rename rewrites them', async () => {
      const w = world({ repo: await makeRepo() });
      const zed = await w.player('Zephyrine Quill', baseAt(1));
      const ann = await w.player('Annabel Rook', baseAt(1, 9));
      const g = await zed.createGrove('Quill Hollow');
      await ann.joinGrove(g.id);
      await zed.createSquad('Quill Gang');
      const gang = (await w.repo.squadOf(zed.id))!.squadId;
      const lines = async () => [...(await w.repo.chatAfter(g.id, 0, 50)), ...(await w.repo.chatAfter(gang, 0, 50))].filter((m) => m.kind === 'system').map((m) => m.text);
      expect((await lines()).some((t) => t.includes('Zephyrine Quill\u2069 founded'))).toBe(true);
      // A staff rename (an offensive name): the founded lines name the new one.
      await w.core.admin.rename('mod', zed.id, { name: 'Calm Heron', reason: 'offensive' });
      expect((await lines()).join('\n')).not.toContain('Zephyrine');
      expect((await lines()).some((t) => t.includes('Calm Heron\u2069 founded'))).toBe(true);
      // The player's own rename, then deletion: nothing names them.
      w.advance(400 * 24 * 3600_000);
      await zed.rename('Quiet Heron');
      await zed.deleteAccount();
      expect((await lines()).join('\n')).not.toMatch(/Heron|Zephyrine/);
    });

    it('security fixes 2026-11-24: the staff log keeps a rename of a deleted player without either name', async () => {
      const w = world({ repo: await makeRepo() });
      const d = await w.player('Rude Name', baseAt(1));
      const other = await w.player('Other One', baseAt(1, 9));
      await w.repo.addStaffAction({ id: 's1', at: w.now(), actor: 'Sam', action: 'rename', playerId: d.id, detail: { from: 'Rude Name', to: 'Calm Name', reason: 'offensive' } });
      await w.repo.addStaffAction({ id: 's2', at: w.now() + 1, actor: 'Sam', action: 'mute', playerId: d.id, detail: { hours: 1 } });
      await w.repo.addStaffAction({ id: 's3', at: w.now() + 2, actor: 'Sam', action: 'rename', playerId: other.id, detail: { from: 'Other One', to: 'Other Two', reason: 'x' } });
      await w.repo.deletePlayer(d.id, 'Calm Name', w.now());
      const rows = await w.repo.staffActions(d.id, 10);
      expect(rows.map((r) => r.action).sort()).toEqual(['mute', 'rename']); // the audit rows stay
      const rename = rows.find((r) => r.action === 'rename')!;
      expect(rename.detail).toEqual({ from: DELETED_PLAYER.name, to: DELETED_PLAYER.name, reason: 'offensive' });
      expect(JSON.stringify(rows)).not.toMatch(/Rude Name|Calm Name/);
      // Another player's rename is untouched.
      expect((await w.repo.staffActions(other.id, 10))[0].detail).toMatchObject({ from: 'Other One', to: 'Other Two' });
    });
  });
}
