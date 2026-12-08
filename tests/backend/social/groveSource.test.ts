/** The Grove screen's port: the same actions against the bot Grove and a real Grove on the server. */
import { COMMUNITY_RULES_VERSION } from '../../../src/backend/net/protocol';
import { describe, expect, it } from 'vitest';
import { InProcessServerAdapter } from '../../../server/inProcess';
import { Analytics, MemoryEventStore } from '../../../src/backend/analytics/events';
import { GameController } from '../../../src/gameplay/control/controller';
import { LocalGroveSource, RemoteGroveSource } from '../../../src/backend/social/groveSource';
import { Connection, type KeyValue } from '../../../src/backend/net/connection';
import { MemorySaveStore } from '../../../src/backend/persist/saveStore';
import { baseAt, rush, world } from '../server/harness';

const kv = (): KeyValue => {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => (v === null ? m.delete(k) : m.set(k, v)) };
};

async function game(w: ReturnType<typeof world>, botRaids = true) {
  const clock = { now: () => w.now() };
  const { controller } = await GameController.start({ clock, store: new MemorySaveStore(), data: w.data, analytics: new Analytics(new MemoryEventStore(), clock, 'test'), botRaids });
  return controller;
}

describe('LocalGroveSource', () => {
  it('joins the bot Grove and chats through village commands', async () => {
    const w = world();
    const c = await game(w);
    const src = new LocalGroveSource(c);
    expect(src.snapshot()).toMatchObject({ kind: 'local', joined: false, canLeave: false });
    expect((await src.join()).ok).toBe(true);
    const snap = src.snapshot();
    expect(snap.joined).toBe(true);
    expect(snap.members.filter((m) => m.you)).toHaveLength(1);
    expect((await src.send('hello friends')).ok).toBe(true);
    expect(src.snapshot().chat.some((m) => m.mine && m.text === 'hello friends')).toBe(true);
    const outside = await src.raidBattle(0);
    if (src.snapshot().raid.phase !== 'live') expect(outside).toHaveProperty('error');
  });
});

describe('RemoteGroveSource', () => {
  it('browses, joins, chats, donates and fights the Grove Raid on the server', async () => {
    const w = world();
    const c = await game(w, false);
    const port = new InProcessServerAdapter(w.core);
    const conn = new Connection({ game: c, builtInUrl: 'test.server', kv: kv(), makePort: () => port, log: () => undefined, rulesAccepted: () => COMMUNITY_RULES_VERSION });
    const src = new RemoteGroveSource(c, conn);
    expect(src.snapshot().loading).toBe(true);

    const ben = await w.player('Ben', baseAt(3));
    const g = await ben.createGrove('Mossy Hollow');
    await src.refresh();
    let snap = src.snapshot();
    expect(snap).toMatchObject({ kind: 'online', loading: false, error: null, joined: false });
    expect(snap.listings.map((x) => x.name)).toEqual(['Mossy Hollow']);

    expect((await src.join(g.id)).ok).toBe(true);
    snap = src.snapshot();
    expect(snap.joined).toBe(true);
    expect(snap.members.map((m) => m.you).sort()).toEqual([false, true]);
    expect(snap.canLeave).toBe(true);

    expect((await src.send('hi Ben')).ok).toBe(true);
    expect((await ben.chat()).messages.some((m) => m.text === 'hi Ben')).toBe(true);

    // Donating: the server records it, then the troop leaves our army and we earn XP.
    const army = { hedgehog_roller: 12 };
    await c.replace({ ...structuredClone(c.state), army });
    await ben.requestTroops(10);
    await src.refresh();
    const req = src.snapshot().requests[0];
    expect(req.name).toBe('Ben');
    const xp = c.state.grove.xp;
    expect((await src.donate(req.id, 'hedgehog_roller')).ok).toBe(true);
    expect(c.state.army.hedgehog_roller).toBe(11);
    expect(c.state.grove.xp).toBe(xp + w.data.troops.hedgehog_roller.housing * w.data.social.xpPerHousing);
    expect(src.snapshot().requests[0].filled).toBe(1);
    // Our own request is not listed for us to fill.
    expect((await src.donate('nope', 'hedgehog_roller')).ok).toBe(false);
    expect(c.state.army.hedgehog_roller).toBe(11);

    // Grove Raid (both of us joined before it started).
    w.intoRaid(1);
    await conn.sync();
    await src.refresh();
    snap = src.snapshot();
    expect(snap.raid.phase).toBe('live');
    expect(snap.raid.bases.length).toBeGreaterThan(0);
    expect(snap.raid.attacksLeft).toBe(2);
    const battle = await src.raidBattle(0);
    if ('error' in battle) throw new Error(battle.error);
    const { deployments } = rush(10);
    const out = battle.finish(deployments, undefined);
    expect(out).not.toBeNull();
    expect(c.state.army.hedgehog_roller ?? 0).toBeLessThan(11);
    await conn.flush();
    await src.refresh();
    expect(src.snapshot().raid.attacksLeft).toBe(1);
    expect(src.snapshot().raid.bases[0].stars).toBe(out!.stars);

    expect((await src.leave()).ok).toBe(true);
    expect(src.snapshot().joined).toBe(false);
  });
});

describe('Report and block in the Alliance screen (roadmap step 15)', () => {
  it('never offers them for the bot Alliance', async () => {
    const w = world();
    const src = new LocalGroveSource(await game(w));
    await src.join();
    expect(src.snapshot()).toMatchObject({ moderation: false, blocked: [] });
    expect((await src.report({ playerId: 'm0', name: 'Bot' }, 'spam', false)).ok).toBe(false);
  });

  it('reports a message (hidden for the reporter at once), and blocks and unblocks players', async () => {
    const w = world();
    const c = await game(w, false);
    const port = new InProcessServerAdapter(w.core);
    const conn = new Connection({ game: c, builtInUrl: 'test.server', kv: kv(), makePort: () => port, log: () => undefined, rulesAccepted: () => COMMUNITY_RULES_VERSION });
    const src = new RemoteGroveSource(c, conn);
    const ben = await w.player('Ben', baseAt(3));
    const g = await ben.createGrove('Mossy Hollow');
    await src.refresh();
    await src.join(g.id);
    const rude = await ben.postChat('rude words');
    const kind = await ben.postChat('kind words');
    await src.refresh();
    let snap = src.snapshot();
    expect(snap.moderation).toBe(true);
    const row = snap.chat.find((m) => m.id === rude.id)!;
    expect(row).toMatchObject({ fromId: ben.id, who: 'Ben', mine: false });
    const r = await src.report({ playerId: row.fromId, name: row.who, messageId: row.id }, 'harassment', false, 'not nice');
    expect(r).toMatchObject({ ok: true });
    snap = src.snapshot();
    expect(snap.chat.map((m) => m.id)).not.toContain(rude.id);
    expect(snap.chat.map((m) => m.id)).toContain(kind.id);
    expect((await w.core.admin.reportQueue('open')).reports).toEqual([expect.objectContaining({ text: 'rude words', reason: 'harassment', note: 'not nice' })]);
    // Block: every message from Ben goes, the member row says so, and Settings lists him.
    expect((await src.block(ben.id)).ok).toBe(true);
    snap = src.snapshot();
    expect(snap.chat.some((m) => m.fromId === ben.id)).toBe(false);
    expect(snap.members.find((m) => m.id === ben.id)!.blocked).toBe(true);
    expect(snap.blocked).toEqual([{ id: ben.id, name: 'Ben' }]);
    expect((await src.unblock(ben.id)).ok).toBe(true);
    expect(src.snapshot().chat.map((m) => m.id)).toContain(kind.id);
  });
});


describe('RemoteGroveSource: own message hidden by moderation (blueprint API-3, release audit INT-08)', () => {
  it('the author sees a notice in its place; other members no longer see it', async () => {
    const w = world();
    const c = await game(w, false);
    const port = new InProcessServerAdapter(w.core);
    const conn = new Connection({ game: c, builtInUrl: 'test.server', kv: kv(), makePort: () => port, log: () => undefined, rulesAccepted: () => COMMUNITY_RULES_VERSION });
    const src = new RemoteGroveSource(c, conn);
    const ben = await w.player('Ben', baseAt(3));
    const g = await ben.createGrove('Hidden Leaf');
    await src.refresh();
    expect((await src.join(g.id)).ok).toBe(true);
    const old = [await w.player('Old1'), await w.player('Old2'), await w.player('Old3')];
    for (const p of old) await p.joinGrove(g.id);
    w.advance(25 * 3600_000);
    expect((await src.send('my words')).ok).toBe(true);
    await src.refresh();
    const mine = src.snapshot().chat.find((m) => m.mine && m.text === 'my words')!;
    expect(mine.moderated).toBeUndefined();
    for (const p of old) await p.report({ kind: 'chat', messageId: mine.id, reason: 'spam' });
    await src.refresh();
    const after = src.snapshot().chat.find((m) => m.id === mine.id);
    expect(after?.moderated).toBe(true);
    expect((await ben.chat()).messages.some((m) => m.id === mine.id)).toBe(false);
    // Another player's hidden message is simply gone for this player (nothing to tell them).
    const other = await ben.postChat('their words');
    await src.refresh();
    expect(src.snapshot().chat.some((m) => m.id === other.id)).toBe(true);
    for (const p of old) await p.report({ kind: 'chat', messageId: other.id, reason: 'spam' });
    await src.refresh();
    expect(src.snapshot().chat.some((m) => m.id === other.id)).toBe(false);
  });
});

describe('RemoteGroveSource: system lines naming a blocked player (blueprint API-1)', () => {
  it('"joined" and "left" lines about a blocked player are hidden; lines about others stay', async () => {
    const w = world();
    const c = await game(w, false);
    const port = new InProcessServerAdapter(w.core);
    const conn = new Connection({ game: c, builtInUrl: 'test.server', kv: kv(), makePort: () => port, log: () => undefined, rulesAccepted: () => COMMUNITY_RULES_VERSION });
    const src = new RemoteGroveSource(c, conn);
    const ben = await w.player('Ben', baseAt(3));
    const g = await ben.createGrove('Hidden Leaf');
    await src.refresh();
    expect((await src.join(g.id)).ok).toBe(true);
    const mal = await w.player('Mal');
    const cid = await w.player('Cid');
    await mal.joinGrove(g.id);
    await cid.joinGrove(g.id);
    await src.refresh();
    expect((await src.block(mal.id)).ok).toBe(true);
    // Mal churns: neither line reaches the player who blocked them.
    w.advance(3600_000);
    await mal.leaveGrove();
    await src.refresh();
    const texts = src.snapshot().chat.filter((m) => m.kind === 'system').map((m) => m.text);
    expect(texts.some((t) => t.includes('Mal'))).toBe(false);
    expect(texts.some((t) => t.includes('Cid') && t.includes('joined'))).toBe(true);
  });
});
