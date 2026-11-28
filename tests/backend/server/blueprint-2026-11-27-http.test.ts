/**
 * Blueprint audit 2026-11-27, API lane, HTTP adapter findings (docs/audit/blueprint-2026-11-27/FINDINGS.md):
 * timeouts (API-5), idempotent answers (API-8), open-route rate keys (API-9), headers (API-11).
 */
import { connect } from 'node:net';
import { describe, expect, it } from 'vitest';
import { setup } from './httpHarness';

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
