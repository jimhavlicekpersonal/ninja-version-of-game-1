/**
 * LOC-5 (blueprint 2026-11-27): Arabic and Hebrew flipped every "→" to "←"; Urdu kept four, so "level 3 to 4" pointed
 * backwards. The checker fails a left-to-right arrow in a right-to-left language.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkLanguage, checkWorksheet } from '../../tools/i18n/lib.mjs';

const languages = (JSON.parse(readFileSync('locales/languages.json', 'utf8')) as { languages: { code: string; script: string; dir: string }[] }).languages;

describe('arrows in right-to-left languages (LOC-5)', () => {
  it('the checker fails a → in a right-to-left language only', () => {
    const ur = languages.find((l) => l.code === 'ur')!;
    const de = languages.find((l) => l.code === 'de')!;
    expect(checkWorksheet(ur, 'ui', { a: 'Lv {n} → {m}' }, { a: { en: 'Lv {n} → {m}', text: 'لیول {n} → {m}' } }).errors.join()).toMatch(/arrow/);
    expect(checkWorksheet(ur, 'ui', { a: 'Lv {n} → {m}' }, { a: { en: 'Lv {n} → {m}', text: 'لیول {n} ← {m}' } }).errors).toEqual([]);
    expect(checkWorksheet(de, 'ui', { a: 'Lv {n} → {m}' }, { a: { en: 'Lv {n} → {m}', text: 'Stufe {n} → {m}' } }).errors).toEqual([]);
  });
  it('no shipped right-to-left worksheet has one', () => {
    for (const l of languages.filter((x) => x.dir === 'rtl')) expect((checkLanguage(l).errors as string[]).filter((e) => /arrow/.test(e)), l.code).toEqual([]);
  });
});
