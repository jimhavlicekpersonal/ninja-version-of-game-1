/**
 * Replaying a command batch on a server-held village, as a pure function of the stored file, the
 * commands and the clock (backend batch 2026-11-13, audit A3). `applyCommands` (village.ts) runs it in
 * place for ordinary batches, and in a re-simulation worker thread (server/resim/worker.ts) when the batch
 * carries battle commands (`trialEnd`, `bountyEnd`, `rematchEnd`, …): each of those runs a whole battle
 * inside `applyCommand`, up to ~0.45 s of CPU at late Keeps, which used to block the API's event loop
 * while the village row was locked. The result is then written under the row lock only if the village
 * did not change meanwhile.
 *
 * No I/O, no clock, no randomness: the same input gives the same output on any thread.
 */
import { deserialize, serialize, type SaveFile } from '../../src/gameplay/sim/save';
import { economyHash, economyOf, type Economy } from '../../src/gameplay/sim/serverEconomy';
import type { GameData, Resources, VillageState } from '../../src/gameplay/sim/types';
import { advance, applyCommand, type Command } from '../../src/gameplay/sim/village';

export interface ReplayStep {
  /** The device's (or village's) number for the command. */
  seq: number;
  /** The time the game said it happened. */
  clientAt: number;
  command: Command;
  /** A refusal decided before the replay (not allowed, too large, locked, too many battles); null: replay it. */
  error: string | null;
}

export interface VillageReplayJob {
  /** The stored village file (a save). */
  file: unknown;
  /** The village's `at` (its last change). */
  at: number;
  now: number;
  /** Commands are dated no earlier than this (MAX_BACKDATE_MS before now). */
  earliest: number;
  /** Times later than now + this count as now. */
  skewMs: number;
  /**
   * Exploit audit XPL-10 (P1-19): commands that start a timer (`TIMER_COMMANDS`) are dated no earlier than this
   * (MAX_TIMER_BACKDATE_MS before now). Absent: `earliest`, as before.
   */
  earliestTimer?: number;
  steps: ReplayStep[];
}

/**
 * XPL-10 (P1-19): commands whose time starts a timer. Dated 12 hours back they finished upgrades, research and
 * training early for free every morning (about 650 Jade of skips a day); they keep only a short window.
 */
export const TIMER_COMMANDS: ReadonlySet<string> = new Set(['place', 'upgrade', 'research', 'train', 'trainArmy', 'topUp']);

/**
 * REQ-B (2026-12-08, independent review 2026-11-18): refusals that only mean "wait for a timer". A queue played
 * offline in which upgrade B used the Artisan that upgrade A freed was dated by the clamp above to A's own time,
 * refused `NO_FREE_BUILDER` and dropped. Such a command is tried again at the end of each timer the server itself
 * holds, in order, up to now: never earlier than the server-known timer, so the clamp keeps its meaning.
 */
const WAIT_FOR_TIMER: ReadonlySet<string> = new Set(['NO_FREE_BUILDER', 'BUSY']);
/** At most this many later times are tried for one command. */
const WAIT_TRIES = 12;

/** Ends of the village's running building and research timers in (after, until], earliest first. */
function timerEnds(state: VillageState, after: number, until: number): number[] {
  const ends = [...state.buildings.map((b) => b.upgrade?.endsAt ?? 0), ...state.research.active.map((r) => r.endsAt)];
  return [...new Set(ends.filter((t) => t > after && t <= until))].sort((a, b) => a - b);
}

export interface ReplayLedgerLine {
  at: number;
  resource: string;
  delta: number;
  balance: number;
  reason: string;
  ref: string;
}

export interface VillageReplayOutcome {
  /** Per step: the time it counted at and its result. */
  outcomes: { seq: number; when: number; ok: boolean; error: string | null }[];
  /** How many steps applied. */
  applied: number;
  /** The village after the batch (only when something applied). */
  file: SaveFile | null;
  /** The village's time after the batch. */
  at: number;
  stateHash: string;
  economy: Economy;
  ledger: ReplayLedgerLine[];
  /** CPU time of the replay. */
  ms: number;
}

/** Ledger lines for every resource that changed (without the player id: the caller adds it). */
export function resourceDiff(before: Resources, after: Resources, at: number, reason: string, ref: string): ReplayLedgerLine[] {
  const out: ReplayLedgerLine[] = [];
  for (const k of Object.keys({ ...before, ...after }) as (keyof Resources)[]) {
    const delta = Math.round((after[k] ?? 0) - (before[k] ?? 0));
    if (delta) out.push({ at, resource: k, delta, balance: Math.round(after[k] ?? 0), reason, ref });
  }
  return out;
}

/**
 * SCR-09 (2026-11-17 review, done 2026-12-10): the ledger lines of one applied command, split by where the change
 * came from. What finishing time did before the command (`advance` to its moment) is written first: the Season
 * Scroll's end-of-season payout as `pass_end:<season>` (what `pass.lastSeason` says it granted), the rest of it
 * (a league chest, an obstacle's Jade) as `settle`; then the command's own change as `command:<type>`. The lines
 * add up to the same difference as one `command:<type>` line per resource did. Ledger only: the village state is
 * still the one `applyCommand` returns.
 */
export function commandLedger(before: VillageState, after: VillageState, when: number, type: string, ref: string, data: GameData): ReplayLedgerLine[] {
  const settled = advance(before, when, data).state;
  const lines: ReplayLedgerLine[] = [];
  const last = settled.pass.lastSeason;
  let fromSettle: Resources = before.resources;
  if (last && last.season !== before.pass.lastSeason?.season) {
    const paid = { ...before.resources };
    for (const [k, v] of Object.entries(last.granted) as [keyof Resources, number][]) if (v > 0 && k in paid) paid[k] += v;
    lines.push(...resourceDiff(before.resources, paid, when, `pass_end:${last.season}`, ref));
    fromSettle = paid;
  }
  lines.push(...resourceDiff(fromSettle, settled.resources, when, 'settle', ref));
  lines.push(...resourceDiff(settled.resources, after.resources, when, `command:${type}`, ref));
  // A line's balance is the running balance after it; the last line of a resource ends at the command's result.
  return lines;
}

export function replayVillage(job: VillageReplayJob, data: GameData): VillageReplayOutcome {
  const t0 = performance.now();
  let state = deserialize(job.file, data);
  let at = job.at;
  let applied = 0;
  const ledger: ReplayLedgerLine[] = [];
  const outcomes: VillageReplayOutcome['outcomes'] = [];
  for (const s of job.steps) {
    const floor = job.earliestTimer !== undefined && TIMER_COMMANDS.has(s.command?.type) ? Math.max(job.earliest, job.earliestTimer) : job.earliest;
    let when = Math.max(at, floor, s.clientAt > job.now + job.skewMs ? job.now : s.clientAt);
    let error = s.error;
    if (!error) {
      let r: ReturnType<typeof applyCommand>;
      try {
        r = applyCommand(state, s.command, when, data);
      } catch {
        r = { ok: false, code: 'INVALID_BATTLE', message: 'That command could not be read.' };
      }
      if (!r.ok && TIMER_COMMANDS.has(s.command?.type) && WAIT_FOR_TIMER.has(r.code)) {
        for (const later of timerEnds(state, when, job.now).slice(0, WAIT_TRIES)) {
          let again: ReturnType<typeof applyCommand>;
          try {
            again = applyCommand(state, s.command, later, data);
          } catch {
            continue;
          }
          if (again.ok) {
            r = again;
            when = later;
            break;
          }
        }
      }
      if (r.ok) {
        ledger.push(...commandLedger(state, r.state, when, s.command.type, String(s.seq), data));
        state = r.state;
        applied++;
        at = when;
      } else error = r.code;
    }
    outcomes.push({ seq: s.seq, when, ok: !error, error });
  }
  return { outcomes, applied, file: applied ? serialize(state, at) : null, at, stateHash: economyHash(state), economy: economyOf(state), ledger, ms: performance.now() - t0 };
}
