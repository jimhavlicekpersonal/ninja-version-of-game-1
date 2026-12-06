/**
 * Blueprint 2026-11-27 DB-5: three alerts could not fire in the case they exist for. `RetentionStalled` and
 * `PurchasesStalled` compared a sum with zero, but a counter that never moved since the last restart had no series,
 * and an empty result never equals zero. `RedisDown` needed the one-second breaker flag to read 0 at every
 * evaluation for five minutes, which light traffic or a hung Redis rarely gives. Now the counters exist at zero from
 * boot, the two rules fall back to `vector(0)`, and Redis errors count too. (No Prometheus here: the rule text and
 * the boot-time series are what is checked.)
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildServer } from '../../../server/app';
import { MemoryRepo } from '../../../server/repo';
import { defaultData as data } from '../../../src/gameplay/sim/data';

const rules = readFileSync(new URL('../../../ops/prometheus/alerts.yml', import.meta.url), 'utf8');
const expr = (alert: string) => {
  const block = rules.split(/\n\s*- alert: /).find((r) => r.startsWith(`${alert}\n`)) ?? '';
  return /expr: ([^\n]+)/.exec(block)?.[1] ?? '';
};

describe('DB-5: alerts that compare with zero can fire', () => {
  it('a freshly started server already reports the counters those alerts read, at zero', async () => {
    const app = buildServer({ repo: new MemoryRepo(), data, metricsToken: 'm' });
    const text = (await app.inject({ method: 'GET', url: '/metrics', headers: { authorization: 'Bearer m' } })).body;
    expect(text).toMatch(/^tk_retention_runs_total 0$/m);
    expect(text).toMatch(/^tk_purchases_total\{environment="Production",store="apple"\} 0$/m);
    expect(text).toMatch(/^tk_purchases_total\{environment="Production",store="google"\} 0$/m);
    expect(text).toMatch(/^tk_account_deletions_total\{result="error"\} 0$/m);
    await app.close();
  });

  it('the stalled rules fall back to zero when there is no series, and Redis down also fires on errors', () => {
    expect(expr('RetentionStalled')).toMatch(/\(sum\(increase\(tk_retention_runs_total\[26h\]\)\) or vector\(0\)\) == 0/);
    expect(expr('PurchasesStalled')).toMatch(/\(sum\(increase\(tk_purchases_total\{environment="Production"\}\[6h\]\)\) or vector\(0\)\) == 0/);
    expect(expr('RedisDown')).toMatch(/sum\(rate\(tk_redis_errors_total\[5m\]\)\) > 0/);
  });
});
