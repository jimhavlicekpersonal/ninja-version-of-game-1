/**
 * Release audit 2026-12-06 R10-6: the wreck chain stamp is a keyed message (each language may write "×N" its own
 * way), and the rival taunt's quotation marks follow the page's language instead of English curly quotes for all.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/presentation/ui/styles.css', 'utf8');
const scene = readFileSync('src/presentation/render/BattleScene.ts', 'utf8');

describe('untranslatable marks (R10-6)', () => {
  it('the stamp comes from the catalog, never a hard-coded ×', () => {
    expect(scene).toMatch(/t\('chain\.stamp'/);
    expect(scene).not.toMatch(/`×\$\{/);
    expect(JSON.parse(readFileSync('locales/en/ui.json', 'utf8'))['chain.stamp']).toContain('{n}');
  });

  it('the taunt uses open-quote and close-quote, with per-language quotes for ja, fr, de and ar', () => {
    expect(css).toMatch(/\.rival-taunt::before \{ content: open-quote; \}/);
    expect(css).toMatch(/\.rival-taunt::after \{ content: close-quote; \}/);
    const rule = (lang: string) => css.split('\n').find((l) => l.includes(`[lang|=${lang}]`) && l.includes('.rival-taunt'));
    expect(rule('ja')).toContain('\\300C');
    expect(rule('fr')).toContain('\\00AB');
    expect(rule('ar')).toContain('\\00AB');
    expect(rule('de')).toContain('\\201E');
  });
});
