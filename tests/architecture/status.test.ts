/**
 * Report section 5 step 10 (quality 9, 11): docs/STATUS.md is generated from the code and must stay current.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADDITIVE_ROWS, statusMarkdown } from '../../tools/status/status';

/** The table with the values of ADDITIVE_ROWS blanked (blueprint REPO-10). */
function withoutAdditiveCounts(md: string): string {
  return md
    .split('\n')
    .map((line) => {
      const row = /^\| (.+?) \| .* \|$/.exec(line);
      return row && ADDITIVE_ROWS.includes(row[1]) ? `| ${row[1]} | (count) |` : line;
    })
    .join('\n');
}

describe('docs/STATUS.md', () => {
  it('matches the code (run npm run status); counts that only grow are not compared', () => {
    expect(withoutAdditiveCounts(readFileSync(join(__dirname, '../../docs/STATUS.md'), 'utf8'))).toBe(withoutAdditiveCounts(statusMarkdown()));
  });

  it('blueprint REPO-10: one more test file or string on a merged branch does not turn main red', () => {
    const md = statusMarkdown();
    const bumped = md.replace(/^\| Test files \| (\d+) \|$/m, (_m, n: string) => `| Test files | ${Number(n) - 1} |`);
    expect(bumped).not.toBe(md);
    expect(withoutAdditiveCounts(bumped)).toBe(withoutAdditiveCounts(md));
    // A number that is not additive (here the save format) still counts.
    const save = md.replace(/^(\| Save format[^|]*\| )(\d+)/m, (_m, head: string, n: string) => `${head}${Number(n) + 1}`);
    expect(save).not.toBe(md);
    expect(withoutAdditiveCounts(save)).not.toBe(withoutAdditiveCounts(md));
  });
});
