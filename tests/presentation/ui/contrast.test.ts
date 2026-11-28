/**
 * A11Y-1 (blueprint 2026-11-27): white labels on the green and blue buttons (every Store price button, Claim, Train,
 * +1), the notification badge and the full-army pill, and the soft ink of storage caps and muted notes, were under the
 * 4.5:1 that 12-15 px text needs. This reads the colours from styles.css and checks the band behind the label
 * (35 % to 65 % of the height of a vertical gradient) against the label colour. It does not measure rendered pages:
 * text shadows, opacity and the disabled filter are not counted.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/presentation/ui/styles.css', 'utf8');
const root = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
const vars = new Map([...root.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
const hex = (c: string) => (c.startsWith('var(') ? vars.get(c.slice(6, -1))! : c);

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a: string, b: string, t: number) => '#' + rgb(a).map((v, i) => Math.round(v * (1 - t) + rgb(b)[i] * t).toString(16).padStart(2, '0')).join('');

/** The first rule for exactly this selector. */
function rule(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(?:^|\\n|\\}\\s*)${esc}\\s*\\{([^}]*)\\}`).exec(css);
  if (!m) throw new Error(`no rule ${selector}`);
  return m[1];
}
function gradientStops(body: string): [string, number][] {
  const g = /background:\s*linear-gradient\(([^;]*)\);/.exec(body)![1];
  const parts = g.split(/,(?![^(]*\))/).map((s) => s.trim());
  return parts.map((p, i) => {
    const [c, pos] = p.split(/\s+(?=\d+%$)/);
    return [hex(c), pos ? parseFloat(pos) : (i / (parts.length - 1)) * 100];
  });
}
function at(stops: [string, number][], p: number): string {
  for (let i = 0; i < stops.length - 1; i++) {
    const [c0, p0] = stops[i];
    const [c1, p1] = stops[i + 1];
    if (p >= p0 && p <= p1) return mix(c0, c1, p1 > p0 ? (p - p0) / (p1 - p0) : 0);
  }
  return stops[stops.length - 1][0];
}

describe('label contrast (A11Y-1)', () => {
  for (const sel of ['.btn.primary', '.btn.sky', '.btn.danger', '.badge', '.army-pill.full']) {
    it(`${sel}: white label on the band behind it is at least 4.5:1`, () => {
      const body = rule(sel);
      const stops = gradientStops(body);
      const ink = /(?:^|;)\s*color:\s*(#[0-9a-f]{3,6})/i.exec(body)?.[1] ?? '#fff';
      const label = ink.length === 4 ? '#' + [...ink.slice(1)].map((c) => c + c).join('') : ink;
      for (const p of [35, 50, 65]) expect(contrast(label, at(stops, p)), `${sel} at ${p}%`).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('soft ink (storage caps, muted notes) on the sheet and panel papers is at least 4.5:1', () => {
    for (const paper of ['#fbf6ea', '#f3e9d4', '#efe3c8']) expect(contrast(vars.get('ink-soft')!, paper), paper).toBeGreaterThanOrEqual(4.5);
  });
});
