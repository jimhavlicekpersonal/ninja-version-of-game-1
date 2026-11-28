/**
 * Periodic jobs that must run on one instance at a time (report section 5
 * step 2, backend A21): each run first claims the job's lease in the database
 * (`Repo.claimJob`, migration 0026). Two instances used to run every job
 * twice, so each Gang War reminder was pushed twice and Google's voided
 * purchases were polled once per instance.
 */
import type { Repo } from './repo';

/** A lease is at least this share of the job's interval, and at most a minute shorter than it (quality Q20). */
const LEASE_SHARE = 0.8;
const LEASE_MARGIN_MS = 60_000;

/** The lease for a job that runs every `everyMs`: a little shorter, so the same holder renews it every run. */
export function leaseFor(everyMs: number): number {
  return Math.max(Math.floor(everyMs * LEASE_SHARE), everyMs - LEASE_MARGIN_MS);
}

/**
 * Backend A21: a job checks its lease before each unit of work it commits (a war's reminder, a batch of
 * deletions). `stillHeld` renews the lease for this holder, and answers false once another instance has
 * taken it (this run outlived its lease: a long pause, a slow database), so the run stops instead of
 * overlapping the new holder's.
 */
export type StillHeld = () => Promise<boolean>;

/** Thrown inside a job when its lease was lost; `runLeased` stops the run quietly. */
export class LeaseLost extends Error {}

/**
 * Blueprint DB-3: how far ahead a renewal keeps a running job's lease. Short, so a run's renewals never push the lease
 * past its next scheduled start (a full lease from the last renewal skipped every other hourly run); long enough
 * that a run checking its lease between units of work keeps it.
 */
export const LEASE_RENEW_MS = 5 * 60_000;

/** Jobs running in this process (by repo, holder and job name): a run still going at its next tick is not started again. */
const running = new WeakMap<Repo, Set<string>>();

/**
 * Run `run` if this instance can take the job's lease (no lease, or a lapsed one; DB-3: also not its own lease still
 * running, so a daily lease on an hourly timer runs once a day). Resolves whether it ran (to the end).
 */
export async function runLeased(repo: Repo, holder: string, now: number, name: string, everyMs: number, run: (stillHeld: StillHeld) => Promise<unknown>, clock: () => number = Date.now): Promise<boolean> {
  const mine = running.get(repo) ?? new Set<string>();
  running.set(repo, mine);
  const id = `${holder}\u0000${name}`;
  if (mine.has(id)) return false;
  mine.add(id);
  try {
    if (!(await repo.claimJob(name, holder, now, leaseFor(everyMs)))) return false;
    const stillHeld: StillHeld = () => repo.renewJob(name, holder, clock() + Math.min(LEASE_RENEW_MS, leaseFor(everyMs)));
    try {
      await run(stillHeld);
    } catch (e) {
      if (e instanceof LeaseLost) return false;
      throw e;
    }
    return true;
  } finally {
    mine.delete(id);
  }
}

/** For jobs: throw LeaseLost unless the lease is still this instance's. */
export async function requireLease(stillHeld: StillHeld | undefined): Promise<void> {
  if (stillHeld && !(await stillHeld())) throw new LeaseLost('job lease taken by another instance');
}
