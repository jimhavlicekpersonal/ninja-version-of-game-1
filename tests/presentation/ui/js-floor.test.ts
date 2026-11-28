/**
 * NAT-5 (blueprint 2026-11-27, JavaScript part): the boot gate admits Chrome/WebView 80, but `String.prototype.replaceAll`
 * needs 85, so the offline Alliance panel threw on WebView 80-84. Game code (everything the browser bundle can reach
 * under src/) never calls it. The CSS floor (`:is()`, logical shorthands, `inset`) is the integrator's.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|js|mjs)$/.test(f) ? [p] : [];
  });
}

describe('the JavaScript floor (NAT-5)', () => {
  it('no game source calls replaceAll (Chrome 85)', () => {
    const hits = [...files('src'), 'locales/runtime.ts'].filter((f) => /\.replaceAll\(/.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')));
    expect(hits).toEqual([]);
  });
});
