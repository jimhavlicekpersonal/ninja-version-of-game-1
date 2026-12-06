// @vitest-environment happy-dom
/**
 * LOC-1 (blueprint 2026-11-27): canvas labels cut the tops and bottoms of tall scripts, because Phaser sizes them from
 * a Latin test string. Every label goes through `canvasTextStyle`, which adds the active script's tallest stacks to
 * the test string, with padding. This checks the style and the call sites; the ink-versus-box measurement per
 * language needs a browser and was not automated.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { canvasTextStyle } from '../../../src/presentation/render/fonts';

afterEach(() => document.documentElement.removeAttribute('data-script'));

describe('canvas labels in tall scripts (LOC-1)', () => {
  it('a tall script adds its own sample to the test string, with padding; Latin keeps the default', () => {
    for (const [script, letter] of [['Arab', 'ل'], ['Mlym', 'ക'], ['Knda', 'ಕ'], ['Orya', 'କ'], ['Taml', 'க'], ['Deva', 'क'], ['Thai', 'ญ'], ['Beng', 'ক'], ['Guru', 'ਖ'], ['Gujr', 'ક']]) {
      document.documentElement.setAttribute('data-script', script);
      const s = canvasTextStyle({ fontSize: '14px' });
      expect(s.testString, script).toContain('|MÉqgy');
      expect(s.testString, script).toContain(letter);
      expect(s.padding?.top, script).toBeGreaterThan(0);
      expect(s.padding?.bottom, script).toBeGreaterThan(0);
    }
    for (const script of ['Latn', 'Cyrl', 'Hans', 'Kore', '']) {
      if (script) document.documentElement.setAttribute('data-script', script);
      expect(canvasTextStyle({ fontSize: '14px' }), script).toEqual({ fontSize: '14px' });
    }
  });

  it('every canvas text label in render/ is styled through it', () => {
    const dir = 'src/presentation/render';
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      if (f === 'artManifest.ts') continue;
      for (const m of src.matchAll(/\.text\(/g)) {
        const head = src.slice(m.index, src.indexOf('{', m.index));
        expect(head.includes('canvasTextStyle('), `${f}: ${src.slice(m.index, m.index + 80)}`).toBe(true);
      }
    }
  });
});
