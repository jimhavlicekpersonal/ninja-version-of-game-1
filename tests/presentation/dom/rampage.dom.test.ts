// @vitest-environment happy-dom
/**
 * Rampage (2026-11-30): the glow at the screen's edges while buildings fall in a row. Decoration only: it sits under
 * every panel, never takes a tap, is hidden from assistive technology and is not painted while off.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { BattleSession } from '../../../src/gameplay/control/battleSession';
import { generateOpponent } from '../../../src/gameplay/sim/battle/basegen';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { BattleHud } from '../../../src/presentation/ui/battleHud';

let hud: BattleHud | null = null;
afterEach(() => {
  hud?.destroy();
  hud = null;
});

function battle() {
  document.body.innerHTML = '<div id="battle-hud"></div>';
  const session = new BattleSession({ seed: 5, base: generateOpponent(321, 6, data), army: { beetle_brute: 6 }, levels: { beetle_brute: 2 }, infiltration: true }, data, 'scout');
  const root = document.getElementById('battle-hud')!;
  hud = new BattleHud({ root, session, myTrophies: 400, troopThumb: () => null, scoutFee: 0, canPayFee: () => true, onHome: () => undefined, onNext: () => undefined, onAttack: () => true, onReplay: () => undefined, onFinished: () => null });
  return { root, hooks: hud.hooks() };
}

describe('heat glow', () => {
  it('is the first layer of the battle HUD, off and out of the accessibility tree', () => {
    const { root } = battle();
    const el = root.firstElementChild as HTMLElement;
    expect(el.className).toBe('b-heat');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.classList.contains('on')).toBe(false);
    expect(el.textContent).toBe('');
  });

  it('follows the level the scene reports and goes off at 0', () => {
    const { root, hooks } = battle();
    const el = root.querySelector('.b-heat') as HTMLElement;
    hooks.heat!(0.5);
    expect(el.classList.contains('on')).toBe(true);
    expect(el.style.opacity).toBe('0.5');
    hooks.heat!(1);
    expect(el.style.opacity).toBe('1');
    hooks.heat!(0);
    expect(el.classList.contains('on')).toBe(false);
    expect(el.style.opacity).toBe('0');
  });

  it('never takes a tap and is not painted while off (styles.css)', () => {
    const css = readFileSync('src/presentation/ui/styles.css', 'utf8');
    const rule = /^\.b-heat \{([^}]*)\}/m.exec(css)![1];
    expect(rule).toMatch(/pointer-events:\s*none/);
    expect(rule).toMatch(/visibility:\s*hidden/);
    expect(rule).toMatch(/opacity:\s*0\b/);
    // Only `#battle-hud button`, `.modal-backdrop` and `.panel` take pointer events inside the battle HUD.
    expect(css).toMatch(/#battle-hud \{[^}]*pointer-events:\s*none/);
  });
});
