/** What the server core needs from its environment (its other ports). */
import type { GameData } from '../../src/gameplay/sim/types';
import type { Repo } from '../repo';
import type { IdentityVerifier } from '../identity/verify';
import type { Metrics } from '../observability';
import type { Leaderboard, MatchLocks } from '../shared';
import type { AppleVerifier } from '../payments/apple';
import type { GoogleVerifier } from '../payments/google';
import type { Pusher } from '../push/push';
import type { RulesRegistry } from '../rules/registry';

/**
 * Server policy knobs (backend batch 2026-11-13). Each has a conservative default (`DEFAULT_POLICY`); the
 * environment can change it (main.ts). Owner decisions sit here rather than in code.
 */
export interface ServerPolicy {
  /** SIGNIN_NONCE_REQUIRED=1: refuse Apple/Google sign-ins without a server nonce (A15). Off: older games still sign in. */
  signInNonceRequired: boolean;
  /** SESSION_IDLE_DAYS: another device's token unused this long is signed out (A16; sliding: every use renews it). */
  sessionIdleDays: number;
  /**
   * DORMANT_ACCOUNT_DAYS: anonymous accounts not seen this long (no purchase, no linked sign-in, not staff,
   * no server-held village above Keep `dormantMaxKeep`) are deleted (A23). 0 turns it off.
   */
  dormantAccountDays: number;
  /** DORMANT_MAX_KEEP: a server-held village above this Keep keeps its account (progress the device may not have). */
  dormantMaxKeep: number;
  /** SANDBOX_CREDIT_DAILY_CAP_USD: Sandbox/test purchases credited per UTC day on the whole server, on production (A24). */
  sandboxDailyCapUsd: number | null;
  /**
   * USD_RATES: US dollars per unit of a currency ({"EUR":1.08,…}), for counting a store-reported local price
   * against the under-18 cap and in revenue reports (GLOBAL-007). A currency without a rate counts at the
   * catalog USD price, as before.
   */
  usdRates: Record<string, number>;
  /**
   * Compliance switches 2026-11-14 (net/compliance.ts). UNDER13_MODE: `offline` (under-13 players do not
   * play online), `limited` (default: fixed phrases only, others' free text withheld, no push, never
   * findable) or `families` (reserved for a verified parental-consent flow; enforced as `limited`).
   */
  under13Mode: import('../../src/backend/net/compliance').Under13Mode;
  /** EU_JADE_VALUE=1: games show the approximate real-money value next to Jade prices in EU storefronts (C16). */
  euJadeValue: boolean;
  /** APPLE_CONSUMPTION_RESPONSE=1: answer App Store CONSUMPTION_REQUESTs for players who consented (A5). */
  appleConsumptionResponse: boolean;
  /** SIGNIFICANT_UPDATE_BUILD: the oldest build counted as a significant update (C02); null: none. */
  significantUpdateBuild: string | null;
  /**
   * Beast Mode SEC-01: REQUIRE_SERVER_VILLAGE=1. Ranked play (honor, ratings, war score, loot, donations, both
   * leaderboards, being matched as a defender) only for players whose village the server holds. Off by default
   * until a release where the game's automatic move has run (owner decision D8).
   */
  requireServerVillage: boolean;
  /**
   * Beast Mode SEC-01 (interim): UPLOAD_ACCOUNT_AGE (default on). A base upload above Keep 5 needs the same
   * account age as a village import. `0` turns it off for a staging server that runs the contract tests (a fresh
   * Keep 15 attacker); production warns while it is off.
   */
  uploadAccountAge: boolean;
  /**
   * Beast Mode SEC-04: LATE_REPORT_RULE=1. A raid report sent later than REPORT_GRACE_MS after Attack by a player who
   * was online meanwhile (another request after the grace) settles as a forfeit: an honest game sends its outbox
   * first on every reconnection. Off by default until a game build with that order is out.
   */
  lateReportRule: boolean;
  /** Beast Mode OPS-09: PRODUCTS_OFF, game product ids not sold right now (a mis-priced offer, a broken delivery). */
  productsOff: string[];
  /** OPS-09: FEATURES_OFF, hello features switched off during an incident (chat, referrals, shared-replays, duels, gangs). */
  featuresOff: string[];
  /**
   * Beast Mode GT-17: PAIR_DAILY_LOOT_SHARE (default 0.5). One attacker takes at most this share of the defender's Keep's
   * `storageLootCapByHall`, per resource, from one server-held village per UTC day (an alternate account fed a main
   * by being raided again and again; exhaustion only halved each raid).
   */
  pairDailyLootShare: number;
  /**
   * Beast Mode SEC-01 (interim, while REQUIRE_SERVER_VILLAGE is off): DEVICE_HONOR_PER_DAY (default 400; 0: off). A
   * player whose village is kept on the device gains at most this much honor from raids per UTC day: its battle
   * reports are trusted, so the ceiling bounds what a modified game can climb in a day.
   */
  deviceHonorPerDay: number;
}

export const DEFAULT_POLICY: ServerPolicy = {
  signInNonceRequired: false,
  sessionIdleDays: 400,
  dormantAccountDays: 730,
  dormantMaxKeep: 3,
  sandboxDailyCapUsd: null,
  usdRates: { USD: 1 },
  under13Mode: 'limited',
  euJadeValue: false,
  appleConsumptionResponse: false,
  significantUpdateBuild: null,
  requireServerVillage: false,
  uploadAccountAge: true,
  lateReportRule: false,
  productsOff: [],
  featuresOff: [],
  pairDailyLootShare: 0.5,
  deviceHonorPerDay: 400,
};

/** Beast Mode OPS-09: the features the operators may switch off without an app update. */
export const SWITCHABLE_FEATURES = ['chat', 'referrals', 'shared-replays', 'duels', 'gangs'] as const;

export interface ServerContext {
  repo: Repo;
  /** Policy knobs (`DEFAULT_POLICY` unless the environment says otherwise). */
  policy: ServerPolicy;
  /** Today's balance data (the live rules engine's). Battles use the engine of their ticket (`rules`). */
  data: GameData;
  /** Battle-rule versions this server can check (roadmap step 73). */
  rules: RulesRegistry;
  /** Where battles are re-simulated: worker threads in production (step 57), in place otherwise. */
  resim: import('../resim/resim').Resimulator;
  /** The signed balance bundle in force (step 76; `data` already has its numbers), or null. */
  balance: import('../../src/backend/net/balanceBundle').BalanceBundle | null;
  /** Experiment arms (report section 5 step 5): offer-timing variants of `balance`, picked by each game itself. */
  /** Chat and chosen names need the current community rules accepted (report section 5 step 7); false only in tools. */
  requireRules?: boolean;
  balanceCohorts?: import('../../src/backend/net/balanceBundle').BalanceBundle[];
  /**
   * Growth batch 2026-11-14 (retention audit G10): the operators' event schedule (EVENT_SCHEDULE_FILE),
   * already played by `data` and `rules`; `/v1/hello` sends it as `events`. Null: the built-in schedule.
   */
  eventSchedule?: import('../../src/backend/net/eventSchedule').EventSchedule | null;
  now(): number;
  /** Unique ids. */
  uuid(): string;
  /** Unguessable secret for new players. */
  newToken(): string;
  /** One-way hash for stored tokens. */
  hash(token: string): Promise<string>;
  /** 0..1, for picking among equally good opponents. */
  random(): number;
  /** A fresh 32-bit battle seed for a ticket (the client never picks it). */
  newSeed(): number;
  /** The honor leaderboard index (the database, or a Redis sorted set). */
  board: Leaderboard;
  /** Who is attacking whom right now (open tickets, or Redis locks). */
  locks: MatchLocks;
  /** Counters and timings (re-simulation, battles, desyncs); a no-op unless the server exposes /metrics. */
  metrics: Metrics;
  /** Checks sign-ins from Apple, Google, Game Center and Play Games (account linking). */
  identity: IdentityVerifier;
  /** Support contact for appeals and Sign in with Apple token revocation (re-audit); absent: none configured. */
  account?: import('../identity/appleTokens').AccountSettings;
  /** Store receipt checkers (roadmap Phase 4); null for a store this server is not set up for. */
  /**
   * `testCreditCapUsd`: on production, the most Sandbox/test purchases (which cost nothing)
   * a player is credited in all (re-audit); absent = no cap (staging, tests).
   */
  payments: { apple: AppleVerifier | null; google: GoogleVerifier | null; web?: import('../payments/paddle').PaddleVerifier | null; testCreditCapUsd?: number };
  /** App Store Server API (compliance switches 2026-11-14: consumption information); absent without its key. */
  appleApi?: import('../payments/appleServerApi').AppleServerApi | null;
  /** Server-sent push (roadmap step 40); a no-op without APNs/FCM keys. */
  push: Pusher;
  /** A structured log line (the request's logger in the HTTP adapter). */
  log(level: 'info' | 'warn' | 'error', msg: string, fields?: Record<string, unknown>): void;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: import('../../src/backend/net/protocol').ErrorCode,
    message: string,
    /** Free names close to a refused one (`name_taken`). */
    readonly suggestions?: string[],
    /** The message as codes (`core/errors.ts` `fail`); absent only on staff-facing errors. */
    readonly parts?: import('../../src/backend/net/protocol').MessageRef[],
  ) {
    super(message);
  }
}

export const HOUR = 3_600_000;
export const MIN = 60_000;
