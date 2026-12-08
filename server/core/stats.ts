/**
 * Shared play statistics (state-of-the-game report, section 5 step 5, growth 1): the events adult
 * players chose to share, and the daily table the operators judge a launch by.
 *
 * - `postStats` keeps a batch after `cleanStatsBatch` (the shared allowlist: only the listed
 *   events and fields). No token, no player id, no IP address: the batch carries only its random
 *   statistics id, so nothing here can be joined to an account.
 * - `deleteStats` forgets everything one statistics id sent (the player turned sharing off).
 * - `rollupStats` (hourly, leased: server/main.ts) rebuilds `stats_daily` for the last 40 install
 *   days (since the growth batch 2026-11-14 from per-id summaries updated incrementally, `statsLocal.ts`
 *   `rollupIncremental`; this full re-read stays as `rollupStats` for tools and comparison): per install day and experiment arm, how many new installs, how many came back on day 1,
 *   7 and 30, finished the tutorial, fought a first raid within 7 days and paid within 7 days.
 * - `statsReport` is the staff view (`GET /admin/v1/stats`).
 * Events are kept STATS_RETENTION_DAYS, then pruned (`retention.ts`).
 */
import { cleanStatsBatch, INSTALL_ID, STATS_DAILY_CAP } from '../../src/backend/net/stats';
import type { StatsResponse } from '../../src/backend/net/protocol';
import type { StatsDailyRow, StatsInstallSummary } from '../repo';
import { HOUR, type ServerContext } from './context';
import { fail } from './errors';

export const DAY_MS = 24 * HOUR;
/** Raw shared events are kept this long (a year and a month: D30 of a year-old cohort, year-on-year). */
export const STATS_RETENTION_DAYS = 400;
/** Install days the rollup rebuilds each run (D30 needs 30, plus late uploads from offline phones). */
export const ROLLUP_DAYS = 40;
/** An event's own time is believed only within this window before arrival (a phone offline for weeks). */
const OLDEST_EVENT_MS = 30 * DAY_MS;
const FUTURE_EVENT_MS = HOUR;

export const utcDay = (t: number) => Math.floor(t / DAY_MS);

export async function postStats(ctx: ServerContext, body: unknown): Promise<StatsResponse> {
  const b = cleanStatsBatch(body);
  if ('error' in b) throw fail(400, 'bad_request', 'stats.refused', { detail: b.error });
  const now = ctx.now();
  // A wrong phone clock must not plant events years away; out of range means "when it arrived".
  const all = b.events.map((e) => ({ ...e, at: e.at < now - OLDEST_EVENT_MS || e.at > now + FUTURE_EVENT_MS ? now : e.at }));
  // Security fixes 2026-11-24 (SECR-01): at most STATS_DAILY_CAP events per statistics id per UTC day of arrival;
  // the rest is answered as not accepted and dropped (a refusal would only make the game send it again).
  const room = await ctx.repo.takeStatsQuota(b.install, utcDay(now), all.length, STATS_DAILY_CAP);
  const events = room < all.length ? all.slice(0, room) : all;
  if (room < all.length) ctx.metrics.count('tk_stats_capped_total', {}, all.length - room);
  if (events.length) await ctx.repo.addStatsEvents(b.install, b.build, b.arm ?? '', events, now);
  // Growth batch 2026-11-14: the offset for local-day counting (statsLocal.ts), kept per statistics id.
  if (events.length && b.tz !== undefined) await ctx.repo.setInstallTz(b.install, b.tz, now);
  ctx.metrics.count('tk_stats_events_total', {}, events.length);
  return { accepted: events.length };
}

export async function deleteStats(ctx: ServerContext, install: unknown): Promise<{ deleted: number }> {
  if (typeof install !== 'string' || !INSTALL_ID.test(install)) throw fail(400, 'bad_request', 'stats.bad_id');
  await ctx.repo.deleteInstall(install.toLowerCase());
  return { deleted: await ctx.repo.deleteStats(install.toLowerCase()) };
}

/** The daily rows for these installs (pure; exported for tests and tools). */
export function cohortRows(installs: StatsInstallSummary[], computedAt: number): StatsDailyRow[] {
  const by = new Map<string, StatsDailyRow>();
  for (const i of installs) {
    const key = `${i.firstDay}|${i.arm}`;
    let r = by.get(key);
    if (!r) by.set(key, (r = { day: i.firstDay, arm: i.arm, installs: 0, d1: 0, d7: 0, d30: 0, tutorialDone: 0, raided7: 0, payers7: 0, computedAt }));
    const days = new Set(i.days);
    r.installs++;
    if (days.has(i.firstDay + 1)) r.d1++;
    if (days.has(i.firstDay + 7)) r.d7++;
    if (days.has(i.firstDay + 30)) r.d30++;
    if (i.tutorialDone) r.tutorialDone++;
    if (i.firstRaidAt !== null && i.firstRaidAt - i.firstAt <= 7 * DAY_MS) r.raided7++;
    if (i.firstPurchaseAt !== null && i.firstPurchaseAt - i.firstAt <= 7 * DAY_MS) r.payers7++;
  }
  return [...by.values()].sort((a, b) => a.day - b.day || a.arm.localeCompare(b.arm));
}

export async function rollupStats(ctx: ServerContext): Promise<{ days: number; rows: number }> {
  const now = ctx.now();
  const to = utcDay(now);
  const from = to - ROLLUP_DAYS;
  const rows = cohortRows(await ctx.repo.statsInstalls(from, to), now);
  await ctx.repo.putStatsDaily(from, to, rows);
  return { days: ROLLUP_DAYS + 1, rows: rows.length };
}

export interface StatsReportRow extends StatsDailyRow {
  /** "2026-11-06". */
  date: string;
  /** Share of the day's installs (0..1); null until that day has passed for the cohort. */
  d1Rate: number | null;
  d7Rate: number | null;
  d30Rate: number | null;
  tutorialRate: number;
  raided7Rate: number | null;
  payers7Rate: number | null;
}

/** The staff view: the last `days` install days (default 60), newest first, with rates where they are known. */
export async function statsReport(ctx: ServerContext, days: unknown): Promise<{ rows: StatsReportRow[]; today: string }> {
  const n = Math.min(400, Math.max(1, Math.floor(Number(days) || 60)));
  const today = utcDay(ctx.now());
  const rate = (k: number, of: number, after: number, day: number) => (day + after < today && of > 0 ? Math.round((k / of) * 1000) / 1000 : null);
  const rows = (await ctx.repo.statsDaily(today - n, today)).map((r) => ({
    ...r,
    date: new Date(r.day * DAY_MS).toISOString().slice(0, 10),
    d1Rate: rate(r.d1, r.installs, 1, r.day),
    d7Rate: rate(r.d7, r.installs, 7, r.day),
    d30Rate: rate(r.d30, r.installs, 30, r.day),
    tutorialRate: r.installs ? Math.round((r.tutorialDone / r.installs) * 1000) / 1000 : 0,
    raided7Rate: rate(r.raided7, r.installs, 7, r.day),
    payers7Rate: rate(r.payers7, r.installs, 7, r.day),
  }));
  return { rows: rows.sort((a, b) => b.day - a.day || a.arm.localeCompare(b.arm)), today: new Date(today * DAY_MS).toISOString().slice(0, 10) };
}

/**
 * Money audit M-32 (G-01): retention and revenue from what the server already holds about every account, not
 * only the adults who share statistics: accounts by creation day, rolling day-1/7/30 retention (seen again at
 * least that long after creating the account, from `last_seen_at`; an approximation, since a player who came
 * back on day 3 only counts as day-1 retained), payer share and revenue within 7 days, and revenue per market
 * (store and storefront country). Aggregates only, no player ids. Production purchases only; refunds excluded.
 * `GET /admin/v1/revenue?days=`.
 */
export async function revenueReport(ctx: ServerContext, days: unknown) {
  const n = Math.min(400, Math.max(1, Math.floor(Number(days) || 60)));
  const now = ctx.now();
  const today = utcDay(now);
  const from = (today - n) * DAY_MS;
  const share = (k: number, of: number, after: number, day: number) => (day + after <= today && of > 0 ? Math.round((k / of) * 1000) / 1000 : null);
  const cohorts = (await ctx.repo.cohortsByDay(from, (today + 1) * DAY_MS)).map((c) => ({
    date: new Date(c.day * DAY_MS).toISOString().slice(0, 10),
    accounts: c.accounts,
    d1: share(c.seen1, c.accounts, 1, c.day),
    d7: share(c.seen7, c.accounts, 7, c.day),
    d30: share(c.seen30, c.accounts, 30, c.day),
    payerShare7: share(c.payers7, c.accounts, 7, c.day),
    revenue7Usd: c.cents7 / 100,
    revenuePerAccount7Usd: c.day + 7 <= today && c.accounts ? Math.round(c.cents7 / c.accounts) / 100 : null,
  }));
  const markets = (await ctx.repo.revenueByMarket(from, now + 1)).map(({ cents, ...m }) => ({ ...m, usd: cents / 100 }));
  const total = markets.reduce((s, m) => s + m.usd, 0);
  return {
    today: new Date(today * DAY_MS).toISOString().slice(0, 10),
    days: n,
    note: 'Rolling retention from last-seen time (an approximation); purchases are Production, credited, refunds excluded; US dollars as counted (GLOBAL-007).',
    totalUsd: Math.round(total * 100) / 100,
    cohorts: cohorts.reverse(),
    markets,
  };
}
