/**
 * LOC-6 (blueprint 2026-11-27): the under-18 spending-limit refusal showed a bare "$" plus two decimals in every
 * language; in Mexico or Canada "$100" reads as local money. The limit is a US-dollar list price, so the device now
 * formats it as US dollars for its language (the Store's own formatter), whatever "$" the translation wrote around the
 * placeholder. Message keys and translations are unchanged; the server sends the limit as a number.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { installCatalog, partsText, setDeviceLocale, sourceText, usdText } from '../../locales/runtime';

const pack = (code: string) => {
  const out: Record<string, string> = {};
  for (const ns of ['messages', 'ui']) {
    const ws = JSON.parse(readFileSync(`locales/${code}/${ns}.json`, 'utf8')) as Record<string, { text?: string }>;
    for (const [k, e] of Object.entries(ws)) if (e?.text) out[k] = e.text;
  }
  return out;
};
afterEach(() => setDeviceLocale('en'));

describe('the under-18 limit is told in US dollars (LOC-6)', () => {
  it('usdText formats a number or a numeric string as US dollars for the language', () => {
    expect(usdText(100, 'en')).toBe('$100.00');
    expect(usdText('100.00', 'es')).toMatch(/US\$/);
    expect(usdText(100, 'fr')).toMatch(/\$US/);
  });

  it('server parts: English unchanged, other languages say US dollars once and no stray "$"', () => {
    const parts = [{ key: 'purchase.minor_cap', params: { limit: 100 } }];
    expect(partsText(parts, 'en')).toBe('Monthly spending limit of $100.00 reached for players under 18. Nothing was charged.');
    // Every shipped language: whatever form of "$" its translation put around {limit}.
    const codes = (JSON.parse(readFileSync('locales/languages.json', 'utf8')) as { languages: { code: string }[] }).languages.map((l) => l.code).filter((c) => c !== 'en');
    for (const code of codes) {
      installCatalog(code, pack(code));
      const text = partsText(parts, code);
      const usd = usdText(100, code);
      expect(text, code).toContain(usd);
      // The only "$" is the one inside the formatted amount.
      expect(text.split('$').length - 1, `${code}: ${text}`).toBe(usd.split('$').length - 1);
      const held = partsText([{ key: 'purchase.over_cap_held', params: { limit: 100 } }], code);
      expect(held.split('$').length - 1, `${code}: ${held}`).toBe(usd.split('$').length - 1);
    }
  });

  it('the device-side refusal (the sim\'s English) reads the same way', () => {
    installCatalog('es', pack('es'));
    const text = sourceText('Monthly spending limit of $100.00 reached for players under 18.', 'es');
    expect(text).toContain(usdText(100, 'es'));
    expect(text.split('$').length - 1).toBe(1);
  });

  it('the server sends the limit as a number', () => {
    const src = readFileSync('server/core/purchases.ts', 'utf8');
    expect(src).not.toMatch(/\(cap \/ 100\)\.toFixed\(2\)/);
  });
});
