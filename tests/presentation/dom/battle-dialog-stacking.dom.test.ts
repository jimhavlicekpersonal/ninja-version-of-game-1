// @vitest-environment happy-dom
/**
 * RUN-1 (blueprint 2026-11-27): on a 360x640 phone the squad-order strip (`.squad-row`, z-index 1) was painted over the
 * "End the battle?" dialog, so neither of its buttons could be tapped. Every battle dialog must stack above every
 * positioned part of the battle HUD. happy-dom does no layout, so this reads the cascade (computed z-index) with the
 * game's stylesheet loaded; the real hit test at 360x640 is `node tools/ui/surfaces.mjs --battle --sizes=360x640`.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BattleSession } from '../../../src/gameplay/control/battleSession';
import { generateOpponent } from '../../../src/gameplay/sim/battle/basegen';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { BattleHud } from '../../../src/presentation/ui/battleHud';

const css = readFileSync('src/presentation/ui/styles.css', 'utf8');
let hud: BattleHud | null = null;
beforeEach(() => localStorage.clear());
afterEach(() => {
  hud?.destroy();
  hud = null;
  document.head.innerHTML = '';
});

const z = (el: Element | null) => {
  const v = el ? getComputedStyle(el).zIndex : 'auto';
  return v === 'auto' || v === '' ? 0 : Number(v);
};

describe('battle dialogs stack above the battle HUD (RUN-1)', () => {
  it('the End-battle dialog is above the squad strip and every other layered battle element', async () => {
    document.head.innerHTML = `<style>${css}</style>`;
    document.body.innerHTML = '<div id="battle-hud"></div>';
    const session = new BattleSession({ seed: 5, base: generateOpponent(321, 6, data), army: { beetle_brute: 6, hedgehog_roller: 10 }, levels: { beetle_brute: 2, hedgehog_roller: 2 }, infiltration: true }, data, 'scout');
    hud = new BattleHud({
      root: document.getElementById('battle-hud')!,
      session,
      myTrophies: 400,
      troopThumb: () => null,
      scoutFee: 0,
      canPayFee: () => true,
      onHome: () => undefined,
      onNext: () => undefined,
      onAttack: () => {
        session.start();
        return true;
      },
      onReplay: () => undefined,
      onFinished: () => null,
    });
    (document.querySelector('.big-attack') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 0));
    (hud as unknown as { tick(): void }).tick();
    const row = document.querySelector('.squad-row');
    expect(row).not.toBeNull();
    (document.querySelector('[data-id="battle-end"]') as HTMLButtonElement).click();
    const backdrop = document.querySelector('#battle-hud .modal-backdrop');
    expect(backdrop).not.toBeNull();
    const zb = z(backdrop);
    expect(zb).toBeGreaterThan(z(row));
    // Every other direct child of the battle HUD that sets a stacking level stays under the dialog.
    for (const el of document.querySelectorAll('#battle-hud > *, #battle-hud .squad-row')) {
      if (el.contains(backdrop)) continue;
      if (el === backdrop) continue;
      expect(z(el), el.className).toBeLessThan(zb);
    }
  });
});
