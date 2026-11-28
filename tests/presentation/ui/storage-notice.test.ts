/**
 * RUN-3 (blueprint 2026-11-27): a new player whose browser cannot save was told only after the tutorial.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { storageNoticePlan } from '../../../src/presentation/ui/storageNotice';

describe('the cannot-save notice (RUN-3)', () => {
  it('a new player is told at once in one line, and the banner follows after the tutorial', () => {
    expect(storageNoticePlan({ persistent: false, failed: false, tutorialDone: false })).toEqual({ toastNow: true, banner: 'afterTutorial' });
  });
  it('a storage error or a returning player gets the banner at once; working storage gets nothing', () => {
    expect(storageNoticePlan({ persistent: false, failed: true, tutorialDone: false })).toEqual({ toastNow: false, banner: 'now' });
    expect(storageNoticePlan({ persistent: false, failed: false, tutorialDone: true })).toEqual({ toastNow: false, banner: 'now' });
    expect(storageNoticePlan({ persistent: true, failed: false, tutorialDone: false })).toEqual({ toastNow: false, banner: null });
  });
  it('main.ts follows the plan', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/storageNoticePlan\(\{ persistent: store\.persistent/);
    expect(main).toMatch(/if \(plan\.toastNow\)/);
  });
});
