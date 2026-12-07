/**
 * Release audit 2026-12-06 R10-1: a balance gate was switched off for one policy and Keep with
 * `if (id === 'casual' && keep === 4) continue;`, which skipped three assertions silently. A known miss must be an
 * `it.fails` with its measured value (visible in the run), never a branch that skips the check.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIRS = ['tests/gameplay/balance', 'tests/gameplay/planned'];
// A comparison of a policy id or a Keep with a literal, followed by `continue` (or `return` inside a loop body).
const EXEMPTION = /if\s*\([^)]*(?:\bid\b|\bkeep\b|\bpolicy\b)\s*===?\s*['"\d][^)]*\)\s*(?:continue|return)\s*;/;

describe('no silent gate exemptions (R10-1)', () => {
  it('no balance gate skips a policy or a Keep with continue/return', () => {
    const hits: string[] = [];
    for (const dir of DIRS) {
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.test.ts'))) {
        readFileSync(join(dir, f), 'utf8').split('\n').forEach((line, i) => {
          if (EXEMPTION.test(line)) hits.push(`${dir}/${f}:${i + 1}: ${line.trim()}`);
        });
      }
    }
    expect(hits).toEqual([]);
  });

  it('the pattern catches the line that started this', () => {
    expect(EXEMPTION.test("        if (id === 'casual' && keep === 4) continue;")).toBe(true);
    expect(EXEMPTION.test('        if (!row) continue;')).toBe(false);
  });
});
