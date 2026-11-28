// @vitest-environment happy-dom
/**
 * SOAK-3 (blueprint 2026-11-27): "A new version is ready" arriving during a battle was toasted inside the hidden village
 * HUD and gone before the player came home. main.ts passes the notice through `whenShown(#hud, …)`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { whenShown } from '../../../src/presentation/ui/whenShown';

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('a village notice waits for the village HUD (SOAK-3)', () => {
  it('runs at once while the HUD is shown', () => {
    const hud = document.createElement('div');
    const said: string[] = [];
    whenShown(hud, 'update', () => said.push('now'));
    expect(said).toEqual(['now']);
  });

  it('during a battle it waits, says it once on coming home, and not again', async () => {
    const hud = document.createElement('div');
    document.body.append(hud);
    hud.hidden = true;
    const said: string[] = [];
    whenShown(hud, 'update', () => said.push('a'));
    whenShown(hud, 'update', () => said.push('b'));
    await settle();
    expect(said).toEqual([]);
    hud.hidden = false;
    await settle();
    expect(said).toEqual(['b']);
    hud.hidden = true;
    await settle();
    hud.hidden = false;
    await settle();
    expect(said).toEqual(['b']);
  });

  it('main.ts sends the service worker notice through it', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/registerServiceWorker\(\(text\) => whenShown\(/);
  });
});
