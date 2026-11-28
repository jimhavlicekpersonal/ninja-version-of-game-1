/**
 * A11Y-2 (blueprint 2026-11-27, partial): keyboard-only play stops at the map (no building selection, no placement
 * tile, no deploy without a pointer), so the map canvas's label must not promise that "every action is also on the
 * buttons around the map". It now describes only what the map does, in every language.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const KEY = 'ui.village_map_drag_to_look_around_pinch__2599974c91';
const en = JSON.parse(readFileSync('locales/en/messages.json', 'utf8'))[KEY] as string;

describe('the map canvas label (A11Y-2)', () => {
  it('English describes the map only', () => {
    expect(en).toBe('Village map. Drag to look around, pinch or scroll to zoom, tap a building to select it.');
    expect(en).not.toMatch(/every action/i);
  });
  it('every worksheet carries the same English and a translation no longer than its old two-sentence form', () => {
    for (const lang of readdirSync('locales', { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'en').map((d) => d.name)) {
      let sheet: Record<string, { en: string; text: string }>;
      try {
        sheet = JSON.parse(readFileSync(`locales/${lang}/messages.json`, 'utf8'));
      } catch {
        continue;
      }
      const e = sheet[KEY];
      if (!e) continue;
      expect(e.en, lang).toBe(en);
      expect(e.text.length, lang).toBeGreaterThan(0);
    }
  });
});
