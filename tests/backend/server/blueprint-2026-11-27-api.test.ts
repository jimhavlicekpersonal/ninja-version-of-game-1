/**
 * Blueprint audit 2026-11-27, API lane (docs/audit/blueprint-2026-11-27/FINDINGS.md): Alliance churn,
 * chat text, report brigades, browse, timeouts, staff queues, names, idempotency, rate keys, pushes, headers.
 */
import { describe, expect, it } from 'vitest';
import { world, HOUR } from './harness';

const refusal = async (p: Promise<unknown>) => p.then(() => null, (e: { status: number; code: string }) => e);
const MIN = 60_000;

describe('API-1: Alliance join and leave churn', () => {
  it('a player who left waits before joining or founding again', async () => {
    const w = world();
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

  it('a member who stayed only a few minutes leaves no system line', async () => {
    const w = world();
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
    const w = world();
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
