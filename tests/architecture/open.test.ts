/** Blueprint 2026-11-27 REPO-8: docs/OPEN.md is generated from the ledgers and must stay current. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openItems, openMarkdown, tables } from '../../tools/status/open';

describe('docs/OPEN.md', () => {
  it('matches the ledgers (run npm run status)', () => {
    expect(readFileSync(join(__dirname, '../../docs/OPEN.md'), 'utf8')).toBe(openMarkdown());
  });

  it('parses Markdown tables by their headers', () => {
    const md = 'x\n\n| ID | Status (done / open) | Notes |\n|---|---|---|\n| A-1 | done | n |\n| A-2 | open | m |\n';
    expect(tables(md)).toEqual([[{ id: 'A-1', 'status (done / open)': 'done', notes: 'n' }, { id: 'A-2', 'status (done / open)': 'open', notes: 'm' }]]);
  });

  it('lists every open ledger row once and no closed one', () => {
    const items = openItems();
    const ids = items.map((i) => `${i.source}#${i.id}`);
    expect(new Set(ids).size).toBe(ids.length);
    expect(items.some((i) => i.id === 'STB-11')).toBe(true); // blocked on devices in PROGRESS.md
    expect(items.some((i) => i.id === 'N24-OPS-1')).toBe(false); // done in PROGRESS.md
    expect(items.some((i) => i.id === 'X-1')).toBe(true); // the blueprint's branch integration
    for (const i of items) expect(['done', 'no change needed'], i.id).not.toContain(i.status);
  });

  it('lists the release audit 2026-12-06 ledger without its carried rows (INT-09)', () => {
    const release = openItems().filter((i) => i.source === 'docs/audit/release-2026-12-06/PROGRESS.md');
    expect(release.some((i) => i.id === 'RT-L2' && i.who === 'code')).toBe(true);
    expect(release.some((i) => i.id === 'INT-04')).toBe(false); // done (rules 12)
    expect(release.some((i) => i.id === 'INT-10' && i.who === 'owner')).toBe(true);
    expect(release.some((i) => i.id === 'R10-3')).toBe(false); // done
    expect(release.some((i) => i.status === 'carried')).toBe(false);
    expect(release.some((i) => i.id === 'ECO-03')).toBe(false); // carried: listed from the bulletproof ledger
    expect(openItems().some((i) => i.id === 'ECO-03' && i.source.includes('bulletproof'))).toBe(true);
  });

  it('lists the exploit audit 2026-12-20 ledger', () => {
    const rows = tables(readFileSync(join(__dirname, '../../docs/audit/exploits-2026-12-20/PROGRESS.md'), 'utf8')).flat();
    expect(rows.length).toBeGreaterThan(20);
    const listed = openItems().filter((i) => i.source === 'docs/audit/exploits-2026-12-20/PROGRESS.md');
    // Every row is either listed as open or carries a closing status; none is dropped by a malformed line.
    for (const r of rows) {
      const closed = ['done', 'no change needed', 'skipped-not-reproduced', 'withdrawn'].includes(r.status.toLowerCase());
      expect(listed.some((i) => i.id === r.id), r.id).toBe(!closed);
      expect(['HIGH', 'MEDIUM-HIGH', 'MEDIUM', 'LOW-MEDIUM', 'LOW'], r.id).toContain(r.sev);
    }
  });
});
