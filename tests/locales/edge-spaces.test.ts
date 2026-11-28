/**
 * LOC-2 (blueprint 2026-11-27): 36 Arabic strings lost the trailing space of a fragment the code glues to a value
 * ("Done in" ran straight into "22s"). The checker failed an added edge space but never a lost one.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkLanguage, checkWorksheet } from '../../tools/i18n/lib.mjs';

const languages = (JSON.parse(readFileSync('locales/languages.json', 'utf8')) as { languages: { code: string; script: string }[] }).languages;
const lang = (code: string) => languages.find((l) => l.code === code)!;

describe('edge spaces of glued fragments (LOC-2)', () => {
  it('a lost trailing or leading space fails in a language written with spaces', () => {
    const r = checkWorksheet(lang('ar'), 'messages', { a: 'Done in ', b: ' and the message removed' }, { a: { en: 'Done in ', text: 'ينتهي خلال' }, b: { en: ' and the message removed', text: 'وأُزيلت الرسالة' } });
    expect(r.errors.join('\n')).toMatch(/a lost the trailing space/);
    expect(r.errors.join('\n')).toMatch(/b lost the leading space/);
  });
  it('allowed: scripts without spaces, a leading comma, a trailing Hebrew maqaf', () => {
    expect(checkWorksheet(lang('ja'), 'messages', { a: 'Done in ' }, { a: { en: 'Done in ', text: '完了まで' } }).errors).toEqual([]);
    expect(checkWorksheet(lang('hu'), 'messages', { a: ' and the message removed' }, { a: { en: ' and the message removed', text: ', és az üzenet el lett távolítva' } }).errors).toEqual([]);
    expect(checkWorksheet(lang('he'), 'messages', { a: 'your account on ' }, { a: { en: 'your account on ', text: 'החשבון שלך ב־' } }).errors).toEqual([]);
  });
  it('the shipped Arabic worksheets keep every edge space', () => {
    const errors = (checkLanguage(lang('ar')).errors as string[]).filter((e) => /lost the (leading|trailing) space/.test(e));
    expect(errors).toEqual([]);
  });
});
