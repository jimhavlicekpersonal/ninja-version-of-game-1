/**
 * 2026-11-16 ledger P7-19 (GLOBAL-010): while the app leaves, the writes that send the waiting actions and reports
 * go with `keepalive`, so the browser finishes them after the page is gone; reads never do, a write larger than the
 * browser's keepalive budget goes without it, and nothing does once the app is back.
 */
import { describe, expect, it } from 'vitest';
import { HttpServerAdapter, KEEPALIVE_MAX_BYTES, memoryTokenStore } from '../../../src/backend/net/httpAdapter';
import { Routes } from '../../../src/backend/net/protocol';

function adapter() {
  const sent: RequestInit[] = [];
  const fetch = (async (_url: string, init: RequestInit) => {
    sent.push(init);
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof globalThis.fetch;
  const port = new HttpServerAdapter('https://example.test', { tokens: memoryTokenStore('t'), fetch, retries: 0, retryDelayMs: 0 });
  return { port, sent };
}

const batch = (pad: number) => ({ device: 'd', commands: [{ seq: 1, at: 0, command: { type: 'noop', pad: 'x'.repeat(pad) } }] });

describe('keepalive while the app leaves (P7-19)', () => {
  it('sends small writes with keepalive only while leaving', async () => {
    const { port, sent } = adapter();
    await port.call('POST', Routes.villageCommands, batch(10));
    port.leaving(true);
    await port.call('POST', Routes.villageCommands, batch(10));
    await port.call('GET', Routes.village);
    port.leaving(false);
    await port.call('POST', Routes.villageCommands, batch(10));
    expect(sent.map((i) => i.keepalive === true)).toEqual([false, true, false, false]);
  });

  it('leaves out keepalive for a write over the browser budget', async () => {
    const { port, sent } = adapter();
    port.leaving(true);
    await port.call('POST', Routes.villageCommands, batch(KEEPALIVE_MAX_BYTES));
    expect(sent[0].keepalive).toBeUndefined();
  });
});
