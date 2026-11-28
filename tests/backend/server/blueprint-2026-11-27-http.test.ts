/**
 * Blueprint audit 2026-11-27, API lane, HTTP adapter findings (docs/audit/blueprint-2026-11-27/FINDINGS.md):
 * timeouts (API-5), idempotent answers (API-8), open-route rate keys (API-9), headers (API-11).
 */
import { connect } from 'node:net';
import { describe, expect, it } from 'vitest';
import { Routes } from '../../../src/backend/net/protocol';
import { scrubUrl } from '../../../src/backend/analytics/sentryEnvelope';
import { redactUrl } from '../../../server/app';
import { checkConfig } from '../../../server/config';
import { APPLE_ROOT_CA_G3_SHA256 } from '../../../server/payments/apple';
import { setup } from './httpHarness';

describe('API-6: the no-sign-in forms count per IPv6 /48 too', () => {
  it('deletion requests and complaints from many /64s of one /48 hit the wide rule', async () => {
    const s = setup({ rateLimits: { deletionRequestWide: { limit: 12, windowMs: 3_600_000 }, complaintWide: { limit: 15, windowMs: 3_600_000 } } });
    const del: number[] = [];
    const com: number[] = [];
    for (let i = 0; i < 12; i++) {
      for (let k = 0; k < 2; k++) del.push((await s.call('POST', Routes.deletionRequests, undefined, { name: `Someone ${i}` }, { ip: `2001:db8:7:${i.toString(16)}::${k + 1}` })).status);
      for (let k = 0; k < 2; k++) com.push((await s.call('POST', Routes.complaints, undefined, { subject: 'a player', reason: 'this is a long enough reason' }, { ip: `2001:db8:7:${i.toString(16)}::${k + 1}` })).status);
    }
    expect(del.filter((x) => x === 202)).toHaveLength(12);
    expect(com.filter((x) => x === 201)).toHaveLength(15);
    expect((await s.call('POST', Routes.deletionRequests, undefined, { name: 'Other site' }, { ip: '2001:db8:8::1' })).status).toBe(202);
  });
});

describe('API-8: stored idempotent answers have a size and a count limit', () => {
  it('a large answer is kept as a marker and a replay runs the route again; old rows beyond the cap go', async () => {
    const s = setup({ idempotentAnswerMaxBytes: 50, idempotentRowsPerScope: 5 });
    const me = await s.register('Sizer');
    const put = (key: string) => s.call('PUT', Routes.privacy, me.token, { findable: 'everyone', showOnline: true }, { headers: { 'idempotency-key': key } });
    const first = await put('k-big');
    expect(first.status).toBe(200);
    const rows = (s.repo as unknown as { idempotencyRows: Map<string, { body: unknown }> }).idempotencyRows;
    const stored = [...rows.values()][0];
    expect(JSON.stringify(stored.body).length).toBeLessThan(60);
    const again = await put('k-big');
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    for (let i = 0; i < 10; i++) await put(`k-${i}`);
    expect(rows.size).toBeLessThanOrEqual(5);
  });
});

describe('API-9: open-route limits follow the address when the token is not a player', () => {
  it('a made-up bearer token per request does not get a fresh bucket', async () => {
    const s = setup();
    const statuses: number[] = [];
    for (let i = 0; i < 40; i++) statuses.push((await s.call('GET', '/v1/replays/shared/ABCDEFGHJK', `made-up-${i}`, undefined, { ip: '198.51.100.7' })).status);
    expect(statuses.filter((x) => x === 429).length).toBeGreaterThanOrEqual(10);
    // A real player keeps their own bucket.
    const me = await s.register('Viewer', '198.51.100.8');
    expect((await s.call('GET', '/v1/replays/shared/ABCDEFGHJK', me.token, undefined, { ip: '198.51.100.7' })).status).not.toBe(429);
  });
});

describe('API-11: response headers and the crash-report path', () => {
  it('API answers carry nosniff and no-store', async () => {
    const s = setup();
    const me = await s.register('Header');
    const r = await s.call('GET', '/v1/me', me.token);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('friend and share codes in the path never reach a crash report', () => {
    expect(scrubUrl('/v1/players/code/KAGE-7Q4M2K?x=1')).toBe('/v1/players/code/[redacted]');
    expect(scrubUrl('/v1/replays/shared/ABCDEFGHJK')).toBe('/v1/replays/shared/[redacted]');
    expect(scrubUrl('/v1/me')).toBe('/v1/me');
    expect(redactUrl('/v1/replays/shared/ABCDEFGHJK')).toBe('/v1/replays/shared/[redacted]');
  });
});

describe("REPO-11: production never trusts a root other than Apple's", () => {
  const prod = { DEPLOY_ENV: 'production', DATABASE_URL: 'postgres://db.internal/k?sslmode=verify-full', ADMIN_TOKENS: `ann:${'a'.repeat(32)}`, CORS_ORIGIN: 'https://game.example', TRUST_PROXY: '1' };
  const testRoot = 'ab'.repeat(32);
  it('another root fingerprint is an error in production and a warning on staging; Apple\'s own passes', () => {
    expect(checkConfig({ ...prod, APPLE_ROOT_CA_SHA256: testRoot }).errors.join('\n')).toMatch(/APPLE_ROOT_CA_SHA256/);
    expect(checkConfig({ ...prod, APPLE_ROOT_CA_SHA256: `${APPLE_ROOT_CA_G3_SHA256},${testRoot}` }).errors.join('\n')).toMatch(/APPLE_ROOT_CA_SHA256/);
    expect(checkConfig({ ...prod, APPLE_ROOT_CA_SHA256: APPLE_ROOT_CA_G3_SHA256.toUpperCase().replace(/(..)/g, '$1:').slice(0, -1) }).errors.join('\n')).not.toMatch(/APPLE_ROOT_CA_SHA256/);
    expect(checkConfig({ ...prod }).errors.join('\n')).not.toMatch(/APPLE_ROOT_CA_SHA256/);
    const staging = checkConfig({ DEPLOY_ENV: 'staging', APPLE_ROOT_CA_SHA256: testRoot });
    expect(staging.errors.join('\n')).not.toMatch(/APPLE_ROOT_CA_SHA256/);
    expect(staging.warnings.join('\n')).toMatch(/APPLE_ROOT_CA_SHA256/);
  });
});

describe('API-5: a half-sent request is not held open', () => {
  it('a body that stops arriving is cut after the body timeout', async () => {
    const { app } = setup({ bodyTimeoutMs: 300 });
    await app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const port = (app.server.address() as { port: number }).port;
      const closed = await new Promise<boolean>((resolve) => {
        const sock = connect(port, '127.0.0.1', () => sock.write('POST /v1/players HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n{"name":"ab'));
        sock.on('error', () => undefined);
        sock.on('close', () => resolve(true));
        setTimeout(() => {
          sock.destroy();
          resolve(false);
        }, 3000).unref();
      });
      expect(closed).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('a keep-alive connection that sent a whole GET is not cut by the body timer', async () => {
    const { app } = setup({ bodyTimeoutMs: 200 });
    await app.listen({ port: 0, host: '127.0.0.1' });
    try {
      const port = (app.server.address() as { port: number }).port;
      const answers = await new Promise<number>((resolve) => {
        let got = 0;
        const sock = connect(port, '127.0.0.1', () => sock.write('GET /healthz HTTP/1.1\r\nHost: x\r\n\r\n'));
        sock.on('data', (d) => {
          got += (String(d).match(/HTTP\/1.1 200/g) ?? []).length;
        });
        setTimeout(() => sock.write('GET /healthz HTTP/1.1\r\nHost: x\r\n\r\n'), 500);
        setTimeout(() => {
          sock.destroy();
          resolve(got);
        }, 900);
      });
      expect(answers).toBe(2);
    } finally {
      await app.close();
    }
  });

  it('the server has a request and a connection timeout', () => {
    const { app } = setup();
    expect(app.server.requestTimeout).toBeGreaterThan(0);
    expect(app.server.requestTimeout).toBeLessThanOrEqual(120_000);
    expect(app.server.timeout).toBeGreaterThan(0);
  });
});
