/**
 * LOC-3 / LOC-4 (blueprint 2026-11-27): one rule for digits. Every formatted number is Western (numberingSystem
 * 'latn'), so text and dates follow: Bangla's 175 strings with Bengali digits are converted (as Hindi, Marathi,
 * Gujarati and Punjabi already were), dates pin 'latn' too (Marathi and Bangla fell back to their own digits), and the
 * checker fails any script's own digits.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { checkLanguage, checkWorksheet, nativeDigits } from '../../tools/i18n/lib.mjs';
import { setDeviceLocale, utcText } from '../../locales/runtime';
import { dateText, useLanguage } from '../../src/presentation/ui/i18n';

const languages = (JSON.parse(readFileSync('locales/languages.json', 'utf8')) as { languages: { code: string; script: string; ready?: boolean }[] }).languages;
const lang = (code: string) => languages.find((l) => l.code === code)!;
afterEach(() => setDeviceLocale('en'));

describe('one digit rule (LOC-3, LOC-4)', () => {
  it('the checker fails native digits in any script', () => {
    expect(nativeDigits('৮ সেকেন্ড')).toBe('৮');
    expect(nativeDigits('१२ and ๑')).toBe('१२๑');
    expect(checkWorksheet(lang('bn'), 'ui', { a: '8 seconds' }, { a: { en: '8 seconds', text: '৮ সেকেন্ড' } }).errors.join()).toMatch(/native digits/);
    expect(checkWorksheet(lang('th'), 'ui', { a: '8 seconds' }, { a: { en: '8 seconds', text: '๘ วินาที' } }).errors.join()).toMatch(/native digits/);
    expect(checkWorksheet(lang('bn'), 'ui', { a: '8 seconds' }, { a: { en: '8 seconds', text: '8 সেকেন্ড' } }).errors).toEqual([]);
  });

  it('no shipped worksheet has native digits', () => {
    for (const l of languages) {
      if (l.code === 'en') continue;
      const bad = (checkLanguage(l).errors as string[]).filter((e) => /native digits|Arabic-Indic digits/.test(e));
      expect(bad, l.code).toEqual([]);
    }
  });

  it('dates use Western digits in Marathi and Bangla, like every number', async () => {
    for (const code of ['mr', 'bn', 'ar', 'hi']) {
      await useLanguage(code);
      const d = dateText(Date.UTC(2026, 10, 27, 13, 5));
      expect(nativeDigits(d), `${code}: ${d}`).toBe('');
      expect(d, code).toMatch(/2026/);
    }
  });

  it('server-sent UTC dates do too', () => {
    for (const code of ['mr', 'bn']) {
      const text = utcText('27 Nov 2026 13:05', code, true);
      expect(text, code).toMatch(/2026/);
      expect(nativeDigits(text), `${code}: ${text}`).toBe('');
    }
  });
});
