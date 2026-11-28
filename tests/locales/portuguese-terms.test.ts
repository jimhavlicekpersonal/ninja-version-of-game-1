/**
 * LOC-7 (blueprint 2026-11-27): Portuguese wrote "aldeia" and "dispositivo" in the terms gate, the Apple consent and
 * the under-13 notices, against "vila" (170 times) and "aparelho" (74) everywhere else. The established terms are
 * used throughout and both pairs are in locales/pt/TERMS.md.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Portuguese uses one word for village and device (LOC-7)', () => {
  it('no worksheet text uses aldeia or dispositivo', () => {
    for (const ns of ['ui', 'messages', 'pages', 'data', 'boot']) {
      const ws = JSON.parse(readFileSync(`locales/pt/${ns}.json`, 'utf8')) as Record<string, { text?: string }>;
      const bad = Object.entries(ws).filter(([, e]) => typeof e?.text === 'string' && /\b(aldeias?|dispositivos?)\b/i.test(e.text)).map(([k]) => k);
      expect(bad, ns).toEqual([]);
    }
  });
  it('the term list names both choices', () => {
    const terms = readFileSync('locales/pt/TERMS.md', 'utf8');
    expect(terms).toMatch(/Device[^\n]*aparelho/);
    expect(terms).toMatch(/aldeia/);
  });
});
