/**
 * Blueprint audit 2026-11-27, API lane (docs/audit/blueprint-2026-11-27/FINDINGS.md): Alliance churn,
 * chat text, report brigades, browse, timeouts, staff queues, names, idempotency, rate keys, pushes, headers.
 */
import { describe, expect, it } from 'vitest';
import { world, HOUR } from './harness';
import { repoFactories } from './pg';
import { BULK_REPORTS_MAX, HIDE_REPORTER_MAX_DISMISSED, MAX_OPEN_REPORTS_PER_REPORTER } from '../../../server/core/moderation';
import { ALLIANCE_REMOVED_DAYS } from '../../../src/backend/net/protocol';

const refusal = async (p: Promise<unknown>) => p.then(() => null, (e: { status: number; code: string }) => e);
const MIN = 60_000;

describe.each(repoFactories)('%s', (_store, make) => {
  describe('API-1: Alliance join and leave churn', () => {
    it('a player who left waits before joining or founding again', async () => {
      const w = world({ repo: await make() });
      const ann = await w.player('Ann');
      const g = await ann.createGrove('Hidden Leaf');
      const mal = await w.player('Mal');
      await mal.joinGrove(g.id);
      await mal.leaveGrove();
      const again = await refusal(mal.joinGrove(g.id));
      expect(again?.status).toBe(429);
      expect(again?.code).toBe('cooldown');
      expect((await refusal(mal.createGrove('Other Clan')))?.status).toBe(429);
      w.advance(31 * MIN);
      await mal.joinGrove(g.id);
    });

    it('the leader removes a member, who may not rejoin that Alliance for ALLIANCE_REMOVED_DAYS (other Alliances after the usual wait)', async () => {
      const w = world({ repo: await make() });
      const ann = await w.player('Ann');
      const g = await ann.createGrove('Hidden Leaf');
      const mal = await w.player('Mal');
      const bob = await w.player('Bob');
      await mal.joinGrove(g.id);
      await bob.joinGrove(g.id);
      // Only the leader removes, never themself.
      expect((await refusal(bob.removeGroveMember(mal.id)))?.status).toBe(403);
      expect((await refusal(ann.removeGroveMember(ann.id)))?.status).toBe(400);
      const view = await ann.removeGroveMember(mal.id);
      expect(view.members.map((m) => m.id)).not.toContain(mal.id);
      expect(await mal.myGrove()).toBeNull();
      expect((await ann.chat()).messages.some((m) => m.kind === 'system' && m.text.includes('was removed from the Alliance'))).toBe(true);
      // Removing someone who is not (or no longer) a member is refused.
      expect((await refusal(ann.removeGroveMember(mal.id)))?.status).toBe(404);
      w.advance(31 * MIN);
      const barred = await refusal(mal.joinGrove(g.id));
      expect(barred?.status).toBe(403);
      // Another Alliance is open after the usual rejoin wait.
      const cid = await w.player('Cid');
      const other = await cid.createGrove('Stone Fist');
      await mal.joinGrove(other.id);
      await mal.leaveGrove();
      w.advance(ALLIANCE_REMOVED_DAYS * 24 * HOUR);
      await mal.joinGrove(g.id);
      expect((await mal.myGrove())?.id).toBe(g.id);
    });

    it('a member who stayed only a few minutes leaves no system line', async () => {
      const w = world({ repo: await make() });
      const ann = await w.player('Ann');
      const g = await ann.createGrove('Hidden Leaf');
      const mal = await w.player('Mal');
      await mal.joinGrove(g.id);
      const before = (await ann.chat()).messages.length;
      w.advance(MIN);
      await mal.leaveGrove();
      expect((await ann.chat()).messages.length).toBe(before);
      // A member who stayed longer is still announced.
      w.advance(31 * MIN);
      await mal.joinGrove(g.id);
      w.advance(HOUR);
      await mal.leaveGrove();
      expect((await ann.chat()).messages.some((m) => m.kind === 'system' && /left/.test(m.text))).toBe(true);
    });

    it('chat pages forward from a cursor without dropping a real message behind system lines', async () => {
      const w = world({ repo: await make() });
      const ann = await w.player('Ann');
      const g = await ann.createGrove('Hidden Leaf');
      const bob = await w.player('Bob');
      await bob.joinGrove(g.id);
      const first = await ann.chat();
      await bob.postChat('meet at the gate');
      for (let i = 0; i < 150; i++) await w.repo.addChat({ id: `sys-${i}`, groveId: g.id, at: w.now(), playerId: null, name: null, text: `line ${i}`, kind: 'system' });
      const page1 = await ann.chat(first.cursor);
      const page2 = await ann.chat(page1.cursor);
      const texts = [...page1.messages, ...page2.messages].map((m) => m.text);
      expect(texts).toContain('meet at the gate');
      expect(texts.filter((t) => t.startsWith('line '))).toHaveLength(150);
    });
  });

  describe('API-2: chat text without direction overrides and invisible characters', () => {
    const back = (s: string) => Array.from(s).reverse().join('');
    it('a contact typed backwards after an override is replaced; invisible and stacked characters are removed', async () => {
      const w = world({ repo: await make() });
      const ann = await w.player('Ann');
      await ann.createGrove('Hidden Leaf');
      for (const plain of ['visit example.com now', 'add me on discord user#1234', 'my telegram is t.me/abcde', 'insta @some.name']) {
        w.advance(MIN);
        const sent = await ann.postChat(`‮${back(plain)}`);
        expect(sent.text, plain).not.toContain('‮');
        expect(sent.text, plain).not.toContain(back(plain));
      }
      for (const hidden of ['hi​there', 'go⁠go', 'tag\u{E0041}\u{E0042}', 'a⁦b⁩c', 'x﻿y']) {
        w.advance(MIN);
        expect((await ann.postChat(hidden)).text, JSON.stringify(hidden)).toMatch(/^[a-z ]+$/); // (U+FEFF counts as white space: a space)
      }
      w.advance(MIN);
      const zalgo = await ann.postChat(`a${'́'.repeat(150)} b`);
      expect(Array.from(zalgo.text.normalize('NFD')).filter((c) => /\p{M}/u.test(c)).length).toBeLessThanOrEqual(5);
      // Joiners some scripts spell with stay between their letters; an emoji sequence keeps its joiner.
      expect((await ann.postChat('می‌خواهم')).text).toBe('می‌خواهم');
      expect((await ann.postChat('👩‍💻 ready')).text).toBe('👩‍💻 ready');
      w.advance(MIN);
      // Only invisible characters: refused as empty (API-2).
      expect((await refusal(ann.postChat('​‮')))?.status).toBe(400);
    });
  });

  describe('API-3: hiding a message needs reporters who were there before it', () => {
    it('fresh accounts that join after a message cannot hide it; members of standing can', async () => {
      const w = world({ repo: await make() });
      const ann = await w.player('Ann');
      const g = await ann.createGrove('Hidden Leaf');
      const old = [await w.player('Old1'), await w.player('Old2'), await w.player('Old3')];
      for (const p of old) await p.joinGrove(g.id);
      w.advance(25 * HOUR);
      const msg = await ann.postChat('attack at dawn');
      const fresh = [await w.player('New1'), await w.player('New2'), await w.player('New3')];
      for (const p of fresh) {
        await p.joinGrove(g.id);
        await p.report({ kind: 'chat', messageId: msg.id, reason: 'spam' });
      }
      expect((await ann.chat()).messages.some((m) => m.id === msg.id)).toBe(true);
      for (const p of old) await p.report({ kind: 'chat', messageId: msg.id, reason: 'spam' });
      expect((await ann.chat()).messages.some((m) => m.id === msg.id)).toBe(false);
    });

    it('reporters whose message reports staff kept dismissing no longer hide messages (their reports still reach staff)', async () => {
      const w = world({ repo: await make() });
      const ann = await w.player('Ann');
      const g = await ann.createGrove('Hidden Leaf');
      const crew = [await w.player('Old1'), await w.player('Old2'), await w.player('Old3')];
      for (const p of crew) await p.joinGrove(g.id);
      w.advance(25 * HOUR);
      // Three brigades of fine messages, each hidden by the crew and brought back by staff.
      for (let i = 0; i < HIDE_REPORTER_MAX_DISMISSED; i++) {
        const fine = await ann.postChat(`fine message ${i}`);
        for (const p of crew) await p.report({ kind: 'chat', messageId: fine.id, reason: 'spam' });
        expect((await ann.chat()).messages.some((m) => m.id === fine.id)).toBe(false);
        const open = (await w.core.admin.reportQueue('open')).reports.find((r) => r.messageId === fine.id)!;
        await w.core.admin.resolveReport(open.id, { action: 'dismiss' });
        expect((await ann.chat()).messages.some((m) => m.id === fine.id)).toBe(true);
      }
      const next = await ann.postChat('attack at dawn');
      for (const p of crew) await p.report({ kind: 'chat', messageId: next.id, reason: 'spam' });
      expect((await ann.chat()).messages.some((m) => m.id === next.id)).toBe(true);
      expect((await w.core.admin.reportQueue('open')).reports.filter((r) => r.messageId === next.id)).toHaveLength(3);
    });
  });

  /** API-4: many older Alliances, then a new one: browse and search still find it. Also run on Postgres (pg-blueprint test). */
  async function browseFindsNewAlliance(w: ReturnType<typeof world>): Promise<void> {
    for (let i = 0; i < 206; i++) {
      const p = await w.player(`Squat${i}`);
      await p.createGrove(`Squat Clan ${i}`);
    }
    w.advance(HOUR);
    const honest = await w.player('Honest');
    await honest.createGrove('Honest Clan');
    const seeker = await w.player('Seeker');
    expect((await seeker.listGroves()).groves.map((g) => g.name)).toContain('Honest Clan');
    expect((await seeker.listGroves('o')).groves.map((g) => g.name)).toContain('Honest Clan');
    // Dormant Alliances leave browse (search still finds them).
    w.advance(15 * 24 * HOUR);
    const later = await w.player('Later');
    await later.createGrove('Later Clan');
    const browse = (await seeker.listGroves()).groves.map((g) => g.name);
    expect(browse).toContain('Later Clan');
    expect(browse).not.toContain('Squat Clan 0');
    expect((await seeker.listGroves('Squat Clan 0')).groves.map((g) => g.name)).toContain('Squat Clan 0');
  }

  describe('API-4: Alliance browse filters and orders before the limit', () => {
    it('a new Alliance is found after 206 older ones; dormant ones leave browse', async () => {
      await browseFindsNewAlliance(world({ repo: await make() }));
    }, 60_000);
  });

  describe('API-8: stored idempotent answers are capped per caller', () => {
    it('keeps the newest `keep` answers of a scope and leaves other scopes alone', async () => {
      const repo = await make();
      await repo.putIdempotent('other', 'x', 200, { a: 1 }, 1, null);
      for (let i = 0; i < 10; i++) await repo.putIdempotent('scope', `k${i}`, 200, { i }, 1000 + i, null, 5);
      expect(await repo.getIdempotent('scope', 'k0')).toBeNull();
      expect(await repo.getIdempotent('scope', 'k4')).toBeNull();
      expect((await repo.getIdempotent('scope', 'k5'))?.body).toEqual({ i: 5 });
      expect((await repo.getIdempotent('scope', 'k9'))?.body).toEqual({ i: 9 });
      expect(await repo.getIdempotent('other', 'x')).not.toBeNull();
    });
  });

  describe('API-6: staff queues put genuine items first; junk is capped', () => {
    it('open reports per reporter are capped, and a report from several older reporters comes first', async () => {
      const w = world({ repo: await make() });
      const targets = [];
      for (let i = 0; i < 25; i++) targets.push(await w.player(`Target${i}`));
      const junk = await w.player('Junk');
      let refused = 0;
      for (const t of targets) await junk.report({ kind: 'player', playerId: t.id, reason: 'spam' }).catch((e: { status: number }) => (refused += e.status === 429 ? 1 : 0));
      expect(refused).toBe(25 - MAX_OPEN_REPORTS_PER_REPORTER);
      const bully = await w.player('Bully');
      const honest = [await w.player('H1'), await w.player('H2'), await w.player('H3')];
      w.advance(25 * HOUR);
      for (const h of honest) await h.report({ kind: 'player', playerId: bully.id, reason: 'harassment' });
      const queue = (await w.core.admin.reportQueue('open')).reports;
      expect(queue[0].targetId).toBe(bully.id);
    });

    it('staff close one reporter\'s wave, or a list, in one bulk action; the backlog is counted', async () => {
      const w = world({ repo: await make() });
      const targets = [];
      for (let i = 0; i < 5; i++) targets.push(await w.player(`Target${i}`));
      const junk = await w.player('Junk');
      for (const t of targets) await junk.report({ kind: 'player', playerId: t.id, reason: 'spam' });
      const bully = await w.player('Bully');
      const honest = await w.player('Honest');
      await honest.report({ kind: 'player', playerId: bully.id, reason: 'harassment' });
      expect(await w.repo.openReportBacklog()).toMatchObject({ open: 6 });
      const done = await w.core.admin.bulkResolveReports('mod', { reporterId: junk.id, action: 'dismiss', note: 'report spam' });
      expect(done.resolved).toHaveLength(5);
      expect(done.skipped).toEqual([]);
      const left = (await w.core.admin.reportQueue('open')).reports;
      expect(left.map((r) => r.targetId)).toEqual([bully.id]);
      // A list: the open one is resolved, a closed one and an unknown one are skipped, not failed.
      const again = await w.core.admin.bulkResolveReports('mod', { ids: [left[0].id, done.resolved[0], 'nope'], action: 'dismiss' });
      expect(again.resolved).toEqual([left[0].id]);
      expect(again.skipped.map((x) => x.why).sort()).toEqual(['conflict', 'not_found']);
      expect(await w.repo.openReportBacklog()).toEqual({ open: 0, oldestAt: null });
      for (const bad of [{ action: 'dismiss' }, { ids: ['a'], reporterId: junk.id, action: 'dismiss' }, { ids: Array.from({ length: BULK_REPORTS_MAX + 1 }, (_, i) => `r${i}`), action: 'dismiss' }, { ids: ['a'], action: 'ban' }]) {
        expect(await w.core.admin.bulkResolveReports('mod', bad).then(() => 0, (e: { status: number }) => e.status), JSON.stringify(bad).slice(0, 60)).toBe(400);
      }
      expect((await w.repo.staffActions(junk.id, 10)).some((a) => a.action === 'bulk-reports' && a.actor === 'mod')).toBe(true);
    });

    it('verified deletion requests come first', async () => {
      const w = world({ repo: await make() });
      for (let i = 0; i < 5; i++) await w.core.requestDeletion({ name: `Nobody ${i}` });
      w.advance(MIN);
      await w.repo.addDeletionRequest({ id: 'real', at: w.now(), playerId: 'p', name: 'Real', contact: '', note: '', status: 'open', resolvedAt: null, resolution: null, verified: true });
      expect((await w.core.admin.deletionQueue('open')).requests[0].id).toBe('real');
    });
  });
});

describe('API-7: Alliance names get the reserved-word check', () => {
  it('official-looking names and their look-alikes are refused; ordinary ones pass', async () => {
    const w = world();
    const p = await w.player('Founder');
    for (const name of ['Kagemura Support', 'Moderator', 'Admin Team', 'Kagemura Staff', 'M0derator']) expect((await refusal(p.createGrove(name)))?.status, name).toBe(400);
    await p.createGrove('Mountain Wolves');
  });
});

describe('API-10: no repeat pushes from one friend request or Gang invite', () => {
  it('cancel and re-send pushes once; a repeated Gang invite pushes once', async () => {
    const pushed: { to: string; type: string }[] = [];
    const w = world();
    w.core.ctx.push.notify = (to: string, m: { type: string }) => void pushed.push({ to, type: m.type });
    const ann = await w.player('Ann');
    const bob = await w.player('Bob');
    for (let i = 0; i < 5; i++) {
      const sent = await ann.sendFriendRequest({ playerId: bob.id });
      await ann.cancelFriendRequest(sent.request!.id);
    }
    expect(pushed.filter((p) => p.to === bob.id && p.type === 'friends')).toHaveLength(1);
    const sent = await ann.sendFriendRequest({ playerId: bob.id });
    await bob.answerFriendRequest(sent.request!.id, true);
    await ann.createSquad('Night Owls');
    await ann.squadInvite(bob.id);
    await ann.squadInvite(bob.id);
    await ann.squadInvite(bob.id);
    expect(pushed.filter((p) => p.to === bob.id && p.type === 'gang')).toHaveLength(1);
  });
});
