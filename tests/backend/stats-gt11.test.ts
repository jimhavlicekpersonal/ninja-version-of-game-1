/**
 * Beast Mode GT-11 step 4 (release audit 2026-12-06, statistics schema 3): `loot_banked` and `defense_seen` carry
 * numbers only (Coins + Provisions rounded to 100, stars, Keep), never an attacker id or name, and go out only
 * through the adult opt-in share like every other statistics event (`STATS_EVENTS` is the only filter).
 */
import { describe, expect, it } from 'vitest';
import { Analytics, MemoryEventStore } from '../../src/backend/analytics/events';
import { cleanStatsEvent, STATS_EVENTS, STATS_SCHEMA } from '../../src/backend/net/stats';
import { MemorySaveStore } from '../../src/backend/persist/saveStore';
import { GameController } from '../../src/gameplay/control/controller';
import { defaultData as data } from '../../src/gameplay/sim/data';

describe('GT-11 balance telemetry events', () => {
  it('are listed with number and boolean fields only, in schema 3', () => {
    expect(STATS_SCHEMA).toBe(3);
    expect(STATS_EVENTS.loot_banked).toEqual({ keep: 'number', loot: 'number' });
    expect(STATS_EVENTS.defense_seen).toEqual({ keep: 'number', stars: 'number', taken: 'number', simulated: 'boolean' });
    expect(cleanStatsEvent({ name: 'defense_seen', at: 1, props: { keep: 4, stars: 2, taken: 1200, simulated: true, opponentName: 'Ann', raider: 'p-1' } })!.props).toEqual({ keep: 4, stars: 2, taken: 1200, simulated: true });
  });

  it('a raid against the village while away logs defense_seen with rounded amounts', async () => {
    let t = Date.UTC(2026, 0, 5);
    const clock = { now: () => t };
    const store = new MemorySaveStore();
    const events = new MemoryEventStore();
    const analytics = new Analytics(events, clock, 'test');
    const first = await GameController.start({ clock, store, data, analytics, botRaids: true });
    // Finish the tutorial so the first-attack shield and new-player rules do not keep every raid away.
    first.controller.dispatch({ type: 'tutorial', step: 9, done: true });
    await first.controller.save();
    let seen: Record<string, unknown>[] = [];
    for (let days = 3; days <= 30 && !seen.length; days += 3) {
      t += 3 * 24 * 3600_000;
      const again = await GameController.start({ clock, store, data, analytics, botRaids: true });
      await again.controller.save();
      seen = (await events.recent(10_000)).filter((e) => e.name === 'defense_seen').map((e) => e.props);
    }
    expect(seen.length).toBeGreaterThan(0);
    for (const p of seen) {
      expect(Object.keys(p).sort()).toEqual(['keep', 'simulated', 'stars', 'taken']);
      expect((p.taken as number) % 100).toBe(0);
      expect(p.simulated).toBe(true);
    }
  });
});
