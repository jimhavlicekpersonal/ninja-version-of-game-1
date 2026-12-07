/**
 * Release audit 2026-12-06 SAV-06: a Keep 15 village moved to the server over a throttled link.
 *
 * The game's own `HttpServerAdapter` (deadline, gzip bodies, idempotency key) talks to the real Fastify server
 * (`buildServer`, memory storage) through Chromium, whose network is throttled with CDP
 * (`Network.emulateNetworkConditions`). Each request the adapter makes is carried by `fetch` inside the page, so the
 * browser's own upload and download throttling applies. The village is a model player's after its regular campaign
 * reached Keep 15 (tools/balance/playerModel.ts).
 *
 *   npx tsx tools/perf/slow-import.ts [--kbps 10] [--latency 400] [--no-gzip] [--village <file>]
 *
 * --no-gzip sends the body plain (a server without `gzip-requests`); --village keeps the model's village in a file
 * (made on the first run, read after) so a second run skips the playthrough of several minutes.
 *
 * Prints JSON: village size (raw and gzip), wall time and outcome per attempt. A timeout is retried once with the
 * same idempotency key, as a player tapping Move again would (the server keeps the first answer).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { buildServer } from '../../server/app';
import { MemoryRepo } from '../../server/repo';
import { HttpServerAdapter, memoryTokenStore } from '../../src/backend/net/httpAdapter';
import { COMMUNITY_RULES_VERSION, Routes } from '../../src/backend/net/protocol';
import { defaultData as data } from '../../src/gameplay/sim/data';
import { serialize } from '../../src/gameplay/sim/save';
import { ModelPlayer, activeHour, normalDays } from '../balance/playerModel';

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
const KBPS = arg('kbps', 10);
const LATENCY = arg('latency', 400);
const DAY = 86_400_000;
const GZIP = !process.argv.includes('--no-gzip');
const villageArg = process.argv.indexOf('--village');
const VILLAGE_FILE = villageArg > 0 ? process.argv[villageArg + 1] : null;

function keep15Village(): { file: unknown; at: number; days: number } {
  const p = new ModelPlayer(data, { raidsPerSession: 2 });
  activeHour(p, 60, 2);
  let days = 0;
  while (p.hallReachedAt[data.hall.levels.length] === undefined && days < 220) {
    normalDays(p, 7);
    days += 7;
  }
  if (p.hallReachedAt[data.hall.levels.length] === undefined) throw new Error('The model player did not reach Keep 15.');
  return { file: serialize(p.state, p.clock.now()), at: p.clock.now(), days };
}

async function main() {
  const village = VILLAGE_FILE && existsSync(VILLAGE_FILE) ? (JSON.parse(readFileSync(VILLAGE_FILE, 'utf8')) as ReturnType<typeof keep15Village>) : keep15Village();
  if (VILLAGE_FILE && !existsSync(VILLAGE_FILE)) writeFileSync(VILLAGE_FILE, JSON.stringify(village));
  const raw = JSON.stringify({ file: village.file });
  let now = village.at - 120 * DAY;
  const app = buildServer({ repo: new MemoryRepo(), data, now: () => now });
  const base = await app.listen({ port: 0, host: '127.0.0.1' });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`${base}${Routes.hello}`);
  const features: string[] = JSON.parse((await page.textContent('body')) ?? '{}').features ?? [];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');

  // Each request through the page: the body as bytes, an abort from the adapter's deadline passed on.
  let next = 0;
  const viaPage = (async (url: string, init: RequestInit) => {
    const id = ++next;
    const body = init.body instanceof Uint8Array ? Buffer.from(init.body).toString('base64') : init.body == null ? null : String(init.body);
    const binary = init.body instanceof Uint8Array;
    const abort = () => void page.evaluate((i) => (globalThis as unknown as { __ctl: Record<number, AbortController> }).__ctl?.[i]?.abort(), id).catch(() => undefined);
    init.signal?.addEventListener('abort', abort);
    try {
      const r = await page.evaluate(
        async ({ id, url, method, headers, body, binary }) => {
          const g = globalThis as unknown as { __ctl: Record<number, AbortController> };
          g.__ctl ??= {};
          const ctl = (g.__ctl[id] = new AbortController());
          const payload = body === null ? undefined : binary ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : body;
          try {
            const res = await fetch(url, { method, headers, body: payload, signal: ctl.signal });
            return { ok: true as const, status: res.status, text: await res.text() };
          } catch (e) {
            return { ok: false as const, error: String(e) };
          }
        },
        { id, url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body, binary },
      );
      if (!r.ok) throw new TypeError(r.error);
      return new Response(r.status === 204 ? null : r.text, { status: r.status, headers: { 'content-type': 'application/json' } });
    } finally {
      init.signal?.removeEventListener('abort', abort);
    }
  }) as typeof fetch;

  const port = new HttpServerAdapter(base, { fetch: viaPage, tokens: memoryTokenStore(''), retries: 0, gzipRequests: () => GZIP && features.includes('gzip-requests') });
  await port.register('Slow Link Tester');
  await port.acceptRules({ version: COMMUNITY_RULES_VERSION });
  now = village.at + 60_000;

  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LATENCY, downloadThroughput: KBPS * 1024, uploadThroughput: KBPS * 1024 });
  const attempts: { ms: number; outcome: string }[] = [];
  for (let i = 0; i < 2; i++) {
    const t0 = Date.now();
    try {
      const v = await port.importVillage(village.file);
      attempts.push({ ms: Date.now() - t0, outcome: `imported (seq ${v.seq}${v.importHeld ? ', held' : ''})` });
      break;
    } catch (e) {
      const err = e as { status?: number; code?: string; message?: string };
      attempts.push({ ms: Date.now() - t0, outcome: `${err.status ?? '?'} ${err.code ?? ''}: ${err.message ?? e}` });
      if (err.status && err.status !== 0) break;
    }
  }
  console.log(
    JSON.stringify(
      {
        link: { kbytesPerSecond: KBPS, latencyMs: LATENCY },
        village: { keep: data.hall.levels.length, campaignDays: village.days, rawBytes: raw.length, gzipBytes: gzipSync(raw).length },
        gzipRequests: GZIP && features.includes('gzip-requests'),
        attempts,
      },
      null,
      2,
    ),
  );
  await browser.close();
  await app.close();
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
