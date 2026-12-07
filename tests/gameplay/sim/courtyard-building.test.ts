/**
 * Blueprint RUN-2 (release audit 2026-12-06 INT-08): with the first Squad Courtyard still under construction, training
 * was refused with "Build a Squad Courtyard to house warriors." although one was being built (the tutorial's train
 * step said to train at the same time). The refusal now says the Courtyard is still being built.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { trainQuoteOn } from '../../../src/gameplay/sim/village';
import { newGame } from './helpers';

const COURTYARD = 'army_camp';

function village(courtyard: 'none' | 'building' | 'built') {
  const { clock, state } = newGame({ acorns: 100_000, dew: 100_000 });
  state.buildings = state.buildings.filter((b) => b.type !== COURTYARD);
  if (!state.buildings.some((b) => b.type === 'burrow_barracks')) state.buildings.push({ id: 'dojo', type: 'burrow_barracks', level: 1, x: 24, y: 30, upgrade: null, collector: null } as never);
  if (courtyard !== 'none') {
    const now = clock.now();
    state.buildings.push({ id: 'cy', type: COURTYARD, level: courtyard === 'built' ? 1 : 0, x: 30, y: 30, upgrade: courtyard === 'building' ? { toLevel: 1, startedAt: now, endsAt: now + 600_000, cost: {} } : null, collector: null } as never);
  }
  return { state, now: clock.now() };
}

describe('training while the first Courtyard is being built (RUN-2)', () => {
  it('says the Courtyard is still being built, not "build one"', () => {
    const { state, now } = village('building');
    const q = trainQuoteOn(state, 'hedgehog_roller', now, data);
    expect(q.ok).toBe(false);
    expect(!q.ok && q.message).toBe('Your Squad Courtyard is still being built.');
  });

  it('with no Courtyard at all it still says to build one', () => {
    const { state, now } = village('none');
    const q = trainQuoteOn(state, 'hedgehog_roller', now, data);
    expect(!q.ok && q.message).toBe('Build a Squad Courtyard to house warriors.');
  });

  it('the new message has an English catalog key (the worksheets follow it; i18n:check)', () => {
    const en = JSON.parse(readFileSync('locales/en/messages.json', 'utf8')) as Record<string, string>;
    expect(Object.values(en)).toContain('Your Squad Courtyard is still being built.');
  });
});
