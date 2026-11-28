/**
 * Tests left out of the default `npm test` (quality 24): the model-player campaigns fight hundreds of
 * real battles (about 36 minutes in CI on 2026-11-27; it was about 50 s when this list was made) and the battle
 * performance check times the simulation on the wall clock. `npm run test:slow` runs exactly these; CI runs them
 * in deploy.yml's own `slow` job, beside the build, so they do not delay the web deploy (blueprint REPO-3). Rerun them after changing costs,
 * times, loot or combat numbers (root CLAUDE.md, Checks).
 */
export const SLOW_TESTS = [
  'tests/gameplay/balance/policies.test.ts',
  'tests/gameplay/balance/progression.test.ts',
  'tests/gameplay/balance/gang-war.test.ts',
  'tests/gameplay/battle/perf.test.ts',
  'tests/gameplay/balance/kits-tiers.test.ts',
  'tests/gameplay/planned/golive-gate.test.ts',
  'tests/gameplay/balance/searched-attacker.test.ts',
  'tests/gameplay/balance/trial-ladder.test.ts',
];
