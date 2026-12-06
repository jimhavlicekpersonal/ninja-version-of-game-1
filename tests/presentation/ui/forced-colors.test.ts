/**
 * A11Y-3 (blueprint 2026-11-27): with a Windows contrast theme on, gradients and box-shadows are dropped, so progress
 * bars, button outlines, sheets and dialogs vanished. styles.css has a `forced-colors: active` block that gives them
 * system-colour borders and fills the bars with Highlight. Checked against the stylesheet, plus one emulated Chromium
 * run (see the UI closure record); not under a real Windows contrast theme.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/presentation/ui/styles.css', 'utf8');

describe('Windows contrast themes (A11Y-3)', () => {
  it('has a forced-colors block covering buttons, pills, sheets, dialogs and every bar fill', () => {
    const start = css.indexOf('@media (forced-colors: active)');
    expect(start).toBeGreaterThan(-1);
    let depth = 0;
    let end = css.indexOf('{', start);
    for (let i = end; i < css.length; i++) {
      if (css[i] === '{') depth++;
      if (css[i] === '}' && --depth === 0) {
        end = i;
        break;
      }
    }
    const block = css.slice(start, end);
    for (const sel of ['.btn', '.round-btn', '.icon-btn', '.chip', '.res', '.sheet', '.modal', '.tut-bubble']) expect(block, sel).toContain(sel);
    for (const bar of ['.progress i', '.res-bar i', '.army-bar i', '.tier-bar i']) expect(block, bar).toContain(bar);
    expect(block).toMatch(/border[^;]*ButtonText/);
    expect(block).toMatch(/background[^;]*Highlight/);
    expect(block).toMatch(/forced-color-adjust:\s*none/);
  });
});
