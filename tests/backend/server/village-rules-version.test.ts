/**
 * R3-15 (2026-11-17 review): the server replays a held village's commands with its live rules only, so a game on
 * older battle rules is asked to update (426 version_mismatch) instead of drifting from the server's village.
 */
import { describe, expect, it } from 'vitest';
import { ClientHeaders, Routes } from '../../../src/backend/net/protocol';
import { SIM_RULES } from '../../../src/gameplay/sim/battle/battle';
import { setup } from './httpHarness';

describe('R3-15: village command batches from older battle rules', () => {
  it('asks a game on older rules to update, and keeps today’s and header-less games as they were', async () => {
    const { call, register } = setup();
    const me = await register('Hayate');
    await call('POST', Routes.village, me.token, {});
    const batch = { device: 'dev-1', commands: [] };
    const old = await call('POST', Routes.villageCommands, me.token, batch, { headers: { [ClientHeaders.simRules]: String(SIM_RULES - 1) } });
    expect(old.status).toBe(426);
    expect(old.body.error).toBe('version_mismatch');
    expect(JSON.stringify(old.body)).toContain('version.too_old');
    const now = await call('POST', Routes.villageCommands, me.token, batch, { headers: { [ClientHeaders.simRules]: String(SIM_RULES) } });
    expect(now.status).toBe(200);
    const none = await call('POST', Routes.villageCommands, me.token, batch);
    expect(none.status).toBe(200);
  });
});
