/**
 * SCR-05 (2026-11-17 review): one advance across both the Season Scroll's end and the league season's end pays
 * them in the order they happened, so a game that ticked in between and one that did not end the same way
 * (what the Scroll's leftovers fitted into storage, and so what a refund would take back).
 */
import { describe, expect, it } from 'vitest';
import { passSeasonEndsAt } from '../../../src/gameplay/sim/pass';
import { seasonEndsAt, seasonOf } from '../../../src/gameplay/sim/ranks';
import { capacity } from '../../../src/gameplay/sim/resources';
import { advance } from '../../../src/gameplay/sim/village';
import type { VillageState } from '../../../src/gameplay/sim/types';
import { data, newGame } from './helpers';

const DAY = 86_400_000;

/** A start time whose Scroll season ends a few days before the league month does. */
function scrollEndsFirst(): number {
  for (let t = Date.UTC(2027, 0, 1); ; t += DAY) {
    const scroll = passSeasonEndsAt(t, data);
    const league = seasonEndsAt(t);
    if (scroll < league - 2 * DAY && scroll > t + DAY) return t;
  }
}

function village(at: number): VillageState {
  const { state } = newGame({ acorns: 0, dew: 0, moonstones: 0 });
  state.pass.points = 20 * data.pass.pointsPerTier;
  state.pass.premium = true;
  state.purchases.push({ id: 'test:pass1', productId: data.pass.productId, usd: 4.99, at });
  state.season = seasonOf(at);
  state.trophies = 3000; // a league whose chest is worth filling storage with
  for (const k of ['acorns', 'dew'] as const) state.resources[k] = capacity(state, data)[k] - 500;
  return state;
}

describe('SCR-05: season ends are paid in time order', () => {
  it('one advance across both ends equals ticking between them', () => {
    const at = scrollEndsFirst();
    const scrollEnd = passSeasonEndsAt(at, data);
    const end = seasonEndsAt(at) + 1000;
    const once = advance(village(at), end, data).state;
    const ticked = advance(advance(village(at), scrollEnd + 1000, data).state, end, data).state;
    expect(once.resources).toEqual(ticked.resources);
    expect(once.pass.lastSeason?.granted).toEqual(ticked.pass.lastSeason?.granted);
    expect(once.purchases[0].premium).toEqual(ticked.purchases[0].premium);
    expect(once.seasonLog?.at(-1)?.chest).toEqual(ticked.seasonLog?.at(-1)?.chest);
  });
});
