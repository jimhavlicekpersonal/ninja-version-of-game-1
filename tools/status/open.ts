/**
 * docs/OPEN.md (blueprint 2026-11-27 REPO-8): one generated list of every finding that is still open in the
 * machine-readable ledgers, with its severity, who can close it and the ledger it comes from. `npm run status`
 * rewrites it beside docs/STATUS.md; `tests/architecture/open.test.ts` fails when it is out of date.
 *
 * Sources (tables with an `ID` and a `Status` column):
 * - docs/audit/bulletproof-2026-11-21/PROGRESS.md (Beast Mode 2026-11-21 and its 2026-11-24 re-audit);
 * - docs/audit/blueprint-2026-11-27/FINDINGS.md (the findings) with its closure/*.md tables (their status);
 * - docs/audit/release-2026-12-06/PROGRESS.md (release audit 2026-12-06, INT-09); its `carried` rows are tracked in
 *   one of the ledgers above and are listed from there, not twice;
 * - docs/audit/understand-2026-11-16/PROGRESS.md (the 2026-11-16 pass, LEDGER-16): its items table (`Item`, `Status`,
 *   `Notes`) and its 2026-11-17 review table (`Id`, `Status`, `What`).
 * The older passes in docs/store/WORLDWIDE_AUDIT.md use their own formats and are not parsed: read its closure
 * records for GLOBAL-001/006/007/008/015/017 and R01-R10.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const PROGRESS = 'docs/audit/bulletproof-2026-11-21/PROGRESS.md';
const BLUEPRINT = 'docs/audit/blueprint-2026-11-27';
const RELEASE = 'docs/audit/release-2026-12-06/PROGRESS.md';
const UNDERSTAND = 'docs/audit/understand-2026-11-16/PROGRESS.md';
/** Ledgers with one row per item (ID or Item, Sev, Kind, Status, Notes or What). */
const LEDGERS = [PROGRESS, RELEASE, UNDERSTAND];

/** A row tracked in another parsed ledger (release audit INT-09): not listed again. */
const CARRIED = 'carried';
/** Statuses that close a finding. */
const CLOSED = new Set(['done', 'no change needed', 'skipped-not-reproduced', 'withdrawn']);
/** `skipped`, `skipped: no longer true` and `done, differently` (the 2026-11-16 ledger's words) close one too. */
const closed = (status: string) => CLOSED.has(status) || /^(skipped|done)\b/.test(status);

export interface OpenItem {
  id: string;
  sev: string;
  status: string;
  who: string;
  source: string;
  what: string;
}

/** Every Markdown table in `md` as rows keyed by their header cells (lower case). */
export function tables(md: string): Record<string, string>[][] {
  const out: Record<string, string>[][] = [];
  const lines = md.split('\n');
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].startsWith('|') || !/^\|[\s|:-]+\|$/.test(lines[i + 1])) continue;
    const head = cells(lines[i]).map((c) => c.toLowerCase());
    const rows: Record<string, string>[] = [];
    for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) {
      const c = cells(lines[i]);
      rows.push(Object.fromEntries(head.map((h, k) => [h, c[k] ?? ''])));
    }
    out.push(rows);
  }
  return out;
}

function cells(line: string): string[] {
  return line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const short = (s: string, n = 110) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** The value of the first column whose header starts with `prefix` (closure files word their headers freely). */
const col = (row: Record<string, string> | undefined, prefix: string) => (row ? (Object.entries(row).find(([k]) => k.startsWith(prefix))?.[1] ?? '') : '');
const statusOf = (row: Record<string, string>) => col(row, 'status').replace(/\*/g, '').replace(/\s*\(.*$/, '').trim().toLowerCase();

/** Who can close an item, from its kind or status. */
function whoFor(kind: string, status: string, notes: string): string {
  const k = `${kind} ${status}`.toLowerCase();
  if (k.includes('owner')) return 'owner';
  if (k.includes('device')) return 'device';
  if (/\b(rules bump|sim_rules)\b/i.test(notes)) return 'code (rules bump)';
  if (/\bowner\b/i.test(notes) && /\b(decision|decide|D\d)\b/.test(notes)) return 'owner';
  // 2026-12-10: a row whose code is done and whose notes leave only an owner or device step ("Open (OWNER): …",
  // "DEVICE: …", "owner (OWN-13)") is that one's to close, whatever its Kind column says.
  if (/\bDEVICE\b|\bdevice (check|kill test)\b/.test(notes)) return 'device';
  if (/\bOWNER\b|\bOWN-\d+|\(owner\)|\bare owner\b|\bowner \(|\bOwner cells\b|\bowner rehearsal\b/.test(notes)) return 'owner';
  if (/\bNEEDS-PLAYERS\b/.test(notes)) return 'live players';
  return 'code';
}

export function openItems(): OpenItem[] {
  const items: OpenItem[] = [];
  for (const ledger of LEDGERS) {
    for (const rows of tables(read(ledger))) {
      if (!rows.length || !('id' in rows[0] || 'item' in rows[0]) || !Object.keys(rows[0]).some((k) => k.startsWith('status'))) continue;
      for (const r of rows) {
        const status = statusOf(r);
        const id = r.id ?? r.item;
        if (!id || closed(status) || status === CARRIED) continue;
        const notes = col(r, 'notes') || col(r, 'what');
        items.push({ id, sev: r.sev ?? '', status, who: whoFor(r.kind ?? '', status, notes), source: ledger, what: short(notes) });
      }
    }
  }
  const findings = tables(read(`${BLUEPRINT}/FINDINGS.md`)).find((rows) => rows.length && 'finding' in rows[0]) ?? [];
  const closure = new Map<string, Record<string, string>>();
  const dir = join(ROOT, BLUEPRINT, 'closure');
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) {
      for (const rows of tables(read(`${BLUEPRINT}/closure/${f}`))) for (const r of rows) if (r.id) closure.set(r.id.replace(/\*/g, ''), r);
    }
  }
  for (const f of findings) {
    const c = closure.get(f.id);
    const status = c ? statusOf(c) : 'open';
    if (closed(status)) continue;
    const notes = col(c, 'notes');
    items.push({ id: f.id, sev: f.sev, status, who: whoFor(col(c, 'who'), status, notes), source: `${BLUEPRINT}/FINDINGS.md`, what: short(f.finding) });
  }
  return items;
}

const SEV_ORDER = ['BLOCKER', 'HIGH', 'MEDIUM-HIGH', 'MEDIUM', 'LOW-MEDIUM', 'LOW'];
const sevRank = (s: string) => {
  const i = SEV_ORDER.indexOf(s.toUpperCase());
  return i < 0 ? SEV_ORDER.length : i;
};

export function openMarkdown(): string {
  const items = openItems().sort((a, b) => sevRank(a.sev) - sevRank(b.sev) || a.who.localeCompare(b.who) || a.id.localeCompare(b.id));
  const count = (who: string) => items.filter((i) => i.who === who).length;
  const esc = (s: string) => s.replace(/\|/g, '\\|');
  return [
    '# Open findings (generated)',
    '',
    'Generated by `npm run status` from the ledgers; do not edit by hand. `tests/architecture/open.test.ts` fails when it is out of date. Close an item in its ledger (fixing commit, test, limits), then run `npm run status`.',
    '',
    `Sources: \`${PROGRESS}\`, \`${BLUEPRINT}/FINDINGS.md\` with \`${BLUEPRINT}/closure/\`, \`${UNDERSTAND}\`, \`${RELEASE}\` (its \`carried\` rows are listed from their own ledger). Not parsed: the older passes in \`docs/store/WORLDWIDE_AUDIT.md\` (GLOBAL-001, 006, 007, 008, 015, 017 and R01-R10 stay open there).`,
    '',
    `${items.length} open: ${count('code')} code, ${count('code (rules bump)')} code needing a battle-rules bump, ${count('owner')} owner, ${count('device')} device, ${count('live players')} needing live players.`,
    '',
    '| ID | Sev | Status | Who can close it | What | Ledger |',
    '|---|---|---|---|---|---|',
    ...items.map((i) => `| ${i.id} | ${i.sev} | ${i.status} | ${i.who} | ${esc(i.what)} | \`${i.source}\` |`),
    '',
  ].join('\n');
}
