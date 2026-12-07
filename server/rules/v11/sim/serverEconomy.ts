/**
 * The server-owned economy (roadmap Phase 2, steps 19-22). When a village
 * lives on the server, the server replays the player's commands with this
 * same simulation and compares one hash: the economy (what can be spent,
 * built, trained, researched or lost in a raid). Everything else in a village
 * (logs, tutorial, offers, cosmetics bookkeeping) stays the device's business.
 * When the hashes differ, the server's economy wins (`withEconomy`).
 *
 * Pure and deterministic, shared by the game and the server.
 */
import type { Command } from './village';
import type { Building, GroveState, Resources, ResearchState, TrainingItem, VillageState } from './types';

export interface Economy {
  resources: Resources;
  buildings: Building[];
  /** Next building id (placing a building takes one). */
  nextId: number;
  army: Record<string, number>;
  training: TrainingItem[];
  research: ResearchState;
  /** Donated warriors in the Alliance Lodge, and the level each fights at. */
  lodge: { troops: GroveState['reinforcements']; levels: GroveState['reinforcementLevels'] };
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function economyOf(s: VillageState): Economy {
  return copy({
    resources: s.resources,
    buildings: s.buildings,
    nextId: s.nextId,
    army: s.army,
    training: s.training,
    research: s.research,
    lodge: { troops: s.grove.reinforcements, levels: s.grove.reinforcementLevels },
  });
}

/** A copy of the village with the server's economy in place of its own. */
export function withEconomy(s: VillageState, e: Economy): VillageState {
  const out = copy(s);
  const eco = copy(e);
  out.resources = eco.resources;
  out.buildings = eco.buildings;
  out.nextId = eco.nextId;
  out.army = eco.army;
  out.training = eco.training;
  out.research = eco.research;
  out.grove.reinforcements = eco.lodge.troops;
  out.grove.reinforcementLevels = eco.lodge.levels;
  return out;
}

/** JSON with object keys sorted at every level, so equal content always gives equal text. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

/** 64-bit FNV-1a (two 32-bit lanes) as 16 hex characters: fast, synchronous, the same everywhere. Not for security. */
export function fnv64(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c ^ (a >>> 7), 0x01000193) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export function economyHash(s: VillageState): string {
  return fnv64(canonicalJson(economyOf(s)));
}

/**
 * Commands a player sends for the server to replay: the ones that change the
 * economy, or that the economy depends on (task and pass claims read stats;
 * `setProfile` sets the under-18 spending cap). The rest are results the
 * server makes itself (attacks, defenses, donations, war chests, honor:
 * `battleEnd`, `settleOnlineAttack`, `applyDefense`, `spendDonation`, …),
 * device-only bookkeeping (tutorial, presets, battle progress, offers), or
 * the offline bot Alliance. Purchases are not here: the server checks the
 * store's receipt and delivers them itself (`grantPurchase` with `verified`,
 * roadmap Phase 4), and takes refunds back (`revokePurchase`).
 */
export const PLAYER_COMMANDS: ReadonlySet<Command['type']> = new Set<Command['type']>([
  'place',
  'move',
  'upgrade',
  'temper',
  'cancel',
  'collect',
  'clear',
  'train',
  'trainArmy',
  'dismiss',
  'cancelTraining',
  'skipTraining',
  'research',
  'cancelResearch',
  'skipResearch',
  'skip',
  'topUp',
  'openDailyChest',
  'scout',
  'trialEnd',
  'trialAlternate',
  'abandonBattle',
  'setProfile',
  'buySkin',
  'claimTask',
  'claimTier',
  'claimAchievement',
  // Save v16 (design re-audit): Clan Stipend claims, Bounty Hunt attacks and settle-the-score rematches.
  'claimStipend',
  // Report section 5 step 8 (save v19): local task days and the 28-day calendar.
  'setLocalTime',
  'claimCalendar',
  'bountyEnd',
  'rematchEnd',
  // P3-07 (2026-11-18): the daily drill, re-simulated by the server like a Trial.
  'drillEnd',
  // P5-08 (2026-11-18): a Keep's seal.
  'claimKeepSeal',
  // SIM_RULES 11 (2026-11-25): hero choice is live; the server's copy must know the chosen hero (`heroFor`).
  'chooseHero',
]);

/** Commands that re-run a whole battle on the server (CPU): a batch may carry only a few. */
export const BATTLE_COMMANDS: ReadonlySet<Command['type']> = new Set<Command['type']>(['trialEnd', 'abandonBattle', 'bountyEnd', 'rematchEnd', 'drillEnd']);

/**
 * Release audit 2026-12-06 RT-2: the fields each player command has (the `Command` union in village.ts;
 * `tests/backend/server/command-log-size.test.ts` holds this table to the type). The server keeps only these before
 * it replays a command and logs it, so a junk field (an accepted no-op carried ~8 KB of it, about 10 GB a day per
 * account at the commands rule) never reaches `command_log`, and the log still replays to the same economy.
 */
export const COMMAND_FIELDS: Readonly<Record<string, readonly string[]>> = {
  place: ['buildingType', 'pay', 'x', 'y'],
  move: ['id', 'x', 'y'],
  upgrade: ['id', 'pay'],
  temper: ['buildingType', 'temper'],
  cancel: ['id'],
  collect: ['id'],
  clear: ['id'],
  train: ['count', 'troop'],
  trainArmy: ['army'],
  dismiss: ['count', 'troop'],
  cancelTraining: ['count', 'index', 'troop'],
  skipTraining: [],
  research: ['troop'],
  cancelResearch: ['troop'],
  skipResearch: ['troop'],
  skip: ['id'],
  topUp: ['then'],
  openDailyChest: ['entropy'],
  scout: ['paid'],
  trialEnd: ['record', 'tier'],
  trialAlternate: [],
  abandonBattle: ['record'],
  setProfile: ['ageBand', 'under18'],
  buySkin: ['skin'],
  claimTask: ['id', 'kind'],
  claimTier: ['tier', 'track'],
  claimAchievement: ['id'],
  claimStipend: [],
  setLocalTime: ['minutes'],
  claimCalendar: [],
  bountyEnd: ['eventKey', 'record'],
  rematchEnd: ['defenseId', 'record'],
  drillEnd: ['record'],
  claimKeepSeal: [],
  chooseHero: ['hero'],
};

/** The fields of a battle record (`BattleRecord`); a record a battle command carries keeps only these. */
export const RECORD_FIELDS: readonly string[] = ['id', 'at', 'kind', 'opponentName', 'setup', 'deployments', 'endTick', 'result', 'trophies', 'leagueBonus', 'eventBonus', 'masteryXp', 'contract', 'chainGain', 'simulated', 'banked', 'overflow', 'stake', 'carry', 'rules', 'ticket', 'settlement', 'rejected', 'war', 'raider', 'rematch', 'drill', 'goalEvent', 'trial'];

const pick = (o: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (Object.hasOwn(o, k) && o[k] !== undefined) out[k] = o[k];
  return out;
};

/**
 * RT-2: a player command with only the fields its type has (its `record` with only a record's fields, a top-up's
 * action with only that action's). Unknown types and non-objects are returned as they are: the shape check refuses them.
 */
export function strippedCommand(cmd: Command): Command {
  const c = cmd as unknown as Record<string, unknown>;
  if (typeof c !== 'object' || c === null || typeof c.type !== 'string' || !Object.hasOwn(COMMAND_FIELDS, c.type)) return cmd;
  const out: Record<string, unknown> = { type: c.type, ...pick(c, COMMAND_FIELDS[c.type]) };
  if (typeof out.record === 'object' && out.record !== null && !Array.isArray(out.record)) out.record = pick(out.record as Record<string, unknown>, RECORD_FIELDS);
  if (typeof out.then === 'object' && out.then !== null && !Array.isArray(out.then)) out.then = strippedCommand(out.then as Command);
  return out as unknown as Command;
}
