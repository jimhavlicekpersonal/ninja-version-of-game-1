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
});
