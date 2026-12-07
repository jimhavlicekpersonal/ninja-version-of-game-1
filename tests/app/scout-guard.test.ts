/**
 * Beast Mode SAV-05, release audit 2026-12-06 Phase C: the app-level test that was missing. A waiting attack report is
 * sent before a match is asked for; while one is still waiting, the guard says `raid.reportPending` and `App.scout`
 * returns before the controller scouts or the server is asked for a match.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../locales/en/ui.json';
import { reportsBeforeMatch, type ReportGateConnection } from '../../src/scoutGuard';

function conn(over: Partial<ReportGateConnection> & { box?: { kind: string }[]; delivers?: boolean } = {}) {
  const box = over.box ?? [];
  let sends = 0;
  const c: ReportGateConnection & { sends: () => number } = {
    online: over.online ?? true,
    port: over.port === undefined ? {} : over.port,
    outbox: () => box,
    async sendReportsBeforeMatch() {
      sends++;
      if (over.delivers) box.length = 0;
    },
    sends: () => sends,
  };
  return c;
}

describe('reports before a match (SAV-05)', () => {
  it('an attack report still waiting after the send blocks the match with raid.reportPending', async () => {
    const c = conn({ box: [{ kind: 'attack' }], delivers: false });
    expect(await reportsBeforeMatch(c)).toBe('raid.reportPending');
    expect(c.sends()).toBe(1);
    expect((en as Record<string, string>)['raid.reportPending']).toBeTruthy();
  });

  it('a report that goes through clears the way', async () => {
    const c = conn({ box: [{ kind: 'attack' }], delivers: true });
    expect(await reportsBeforeMatch(c)).toBeNull();
    expect(c.sends()).toBe(1);
  });

  it('nothing waiting, offline or without a server: no send, no block', async () => {
    for (const c of [conn(), conn({ box: [{ kind: 'attack' }], online: false }), conn({ box: [{ kind: 'attack' }], port: null })]) {
      expect(await reportsBeforeMatch(c)).toBeNull();
      expect(c.sends()).toBe(0);
    }
  });

  it('only attack reports block (a waiting Alliance raid or Gang War report does not)', async () => {
    const c = conn({ box: [{ kind: 'raid' }, { kind: 'gangwar' }], delivers: false });
    expect(await reportsBeforeMatch(c)).toBeNull();
  });

  it('App.scout returns on the guard before it scouts or asks for a match', () => {
    const src = readFileSync(join(__dirname, '../../src/app.ts'), 'utf8');
    const body = src.slice(src.indexOf('async scout('));
    const guard = body.indexOf('await reportsBeforeMatch(this.d.connection)');
    expect(guard).toBeGreaterThan(0);
    expect(body.indexOf('return;', guard)).toBeLessThan(body.indexOf('c.scout(paid)'));
    expect(guard).toBeLessThan(body.indexOf('port.match()'));
  });
});
