/** Shared simulation types. No rendering code may live in src/sim. */

export type ResourceKind = 'acorns' | 'dew' | 'nightsap' | 'moonstones';
export const RESOURCE_KINDS: readonly ResourceKind[] = ['acorns', 'dew', 'nightsap', 'moonstones'];

export type Resources = Record<ResourceKind, number>;
export type Cost = Partial<Record<ResourceKind, number>>;

export type BuildingType = string;
export type BuildingCategory = 'hall' | 'collector' | 'storage' | 'builder' | 'military' | 'defense' | 'hedge' | 'trap' | 'support' | 'decor' | 'obstacle' | 'social';

export interface UpgradeTimer {
  /** Level the building will have when the timer ends. */
  toLevel: number;
  startedAt: number;
  endsAt: number;
  /** What was paid, so a cancel can refund part of it. */
  cost: Cost;
  /** The share of `cost` bought with Jade in the same step (`topUp`, save v22): a cancel gives that share back as Jade. */
  topUp?: TopUpPaid;
}

/**
 * Balance audit CU-3 (save v22): the part of an action's cost a `topUp` bought with Jade. A cancel refunds
 * `cost - topUp.cost` as resources and `topUp.jade` (at the same fraction) as Jade, so Jade never turns into
 * resources sitting in storage (TOP_UP.md rule 1).
 */
export interface TopUpPaid {
  cost: Cost;
  jade: number;
}

export interface CollectorState {
  /** Output already banked in the collector (not yet in storage). */
  stored: number;
  /** Production accrues from this timestamp at the building's current rate. */
  accrueFrom: number;
}

export interface Building {
  id: string;
  type: BuildingType;
  /** 0 means "under construction, not finished yet". */
  level: number;
  /** Top-left tile of the footprint. */
  x: number;
  y: number;
  upgrade: UpgradeTimer | null;
  collector: CollectorState | null;
  /**
   * Tempering (save v21, battle.json `temper`): this building's profile, shared by every building of its type.
   * Absent when untempered: never store `{}` or zeros (the server's economy hash must not change for
   * villages that never tempered).
   */
  temper?: Temper;
}

/** Tempering axes (battle.json `temper`): Reach (range), Blast (splash), Watch (anti-air, anti-aura, traps). */
export type TemperAxis = 'reach' | 'blast' | 'watch';
/** Points per axis in steps of 1/`temper.steps`; their sum is at most `steps`; absent axes are 0. */
export type Temper = Partial<Record<TemperAxis, number>>;

export interface TemperAxisDef {
  /** Tiles of range added at full weight. */
  range?: number;
  /** Damage given up at full weight (additive across axes). */
  damageCost?: number;
  /** From this share of Reach the tower prefers attackers fighting from `prefersBeyond` tiles. */
  preferFarAt?: number;
  prefersBeyond?: number;
  /** Splash radius at full weight. */
  splashRadius?: number;
  /** Fire interval lengthened by this share at full weight. */
  fireSlow?: number;
  /** Rules 10 hook, not set in shipped data (P4-10, BNL-10): extra damage against a warrior class (`cls`). */
  versus?: { cls: string; bonus: number };
  /**
   * SIM_RULES 11 (GT-07): the tower reads varied armies. With more than `kindsFree` kinds of warrior on the field
   * (own deployed warriors; not the hero, summons or abilities), its shots deal `perKind` more damage per extra kind
   * at full weight (x the axis share). A focused family army is the answer to a base tempered this way.
   */
  kindsFree?: number;
  perKind?: number;
}

/** What a tempered base takes off the attackers' support (`TemperDef.troopCuts`). */
export interface TemperTroopCuts {
  heal?: number;
  aura?: number;
  splashAura?: number;
  revive?: number;
}

/** A base-wide effect of the base's temper profile on another building type. */
export interface TemperBaseWideDef {
  /** Damage raised by this share at a full profile. */
  damage?: number;
  /** Fire interval shortened by this share at a full profile. */
  fireFaster?: number;
  /** Counter effect radius widened by this many tiles. */
  radius?: number;
  /** Counter effect cuts (`healCutPct`, `auraCutPct`) raised by this much. */
  cutAdd?: number;
}

export type TemperFamily = 'ranged' | 'air' | 'ground';

export interface TemperDef {
  /** Built, not live (Rules 10): the exponent on an axis's weight for class hunting and base-wide effects. Absent = 1. */
  convexity?: number;
  unlockKeep: number;
  steps: number;
  retemperCostShare: number;
  types: Record<BuildingType, Partial<Record<TemperAxis, TemperAxisDef>>>;
  baseWide: Partial<Record<TemperAxis, Record<BuildingType, TemperBaseWideDef>>>;
  /**
   * Base-wide cuts to the attackers' support (by the base's mean temper on an axis, at full weight): healing,
   * toughness/haste auras, the Mountain Shield's splash cover and revives. Capped at 0.9 in total.
   */
  troopCuts?: Partial<Record<TemperAxis, TemperTroopCuts>>;
  offers: { recentRaids: number; counterShare: number; counters: Record<TemperFamily, Record<BuildingType, Temper>> };
  rivals: Record<string, { tempers: Record<BuildingType, Temper>; lootScale: number; biasShift: number }>;
}

export interface TrainingItem {
  troop: string;
  startedAt: number;
  endsAt: number;
  cost: Cost;
  /** Save v22: the share bought with Jade (`TopUpPaid`). */
  topUp?: TopUpPaid;
}

/** One research in progress. */
export interface ActiveResearch {
  troop: string;
  toLevel: number;
  startedAt: number;
  endsAt: number;
  cost: Cost;
  /** Save v22: the share bought with Jade (`TopUpPaid`). */
  topUp?: TopUpPaid;
}

/**
 * Troop research done in the Training Dojo (no builder needed). The Clan Keep
 * sets how many run at once (hall.json `researchLanes`); one per troop type.
 */
export interface ResearchState {
  /** Researched level per troop type; missing means level 1. */
  levels: Record<string, number>;
  /** Research in progress, oldest first. */
  active: ActiveResearch[];
}

export interface VillageState {
  createdAt: number;
  /** Last time the game was open (used for offline progress). */
  lastSeenAt: number;
  resources: Resources;
  buildings: Building[];
  nextId: number;
  /** Trained troops ready to attack, by troop type. */
  army: Record<string, number>;
  /**
   * Balance audit CU-7 (save v22): what `n` of the ready warriors of a type cost from storage (Jade top-ups left out),
   * so dismissing refunds the price paid, not today's research level's price. Warriors trained before v22 are not
   * tracked (`n` below the army count) and refund at today's price, as before.
   */
  armyPaid?: Record<string, { n: number; cost: Cost }>;
  /** Barracks queue; items finish one after another. */
  training: TrainingItem[];
  /** Troop levels and the research in progress. */
  research: ResearchState;
  /** The opponent found by scouting, kept until it is attacked or the player pays for Next. */
  scout: { seed: number } | null;
  /** Attacks this player made, newest last (for replays). */
  battleLog: import('./battle/types').BattleRecord[];
  /** Per-village seed and counter for deterministic generation (opponents, raids). */
  seed: number;
  nextSeed: number;
  /** Leaf rank. */
  trophies: number;
  /** No raids against this village before this time. */
  shieldUntil: number;
  /** Raids against this village, newest last. */
  defenseLog: import('./battle/types').BattleRecord[];
  /** Monthly season (UTC year * 12 + month) last processed. */
  season: number;
  /** Offline raids have been simulated up to this time. */
  raidCheckAt: number;
  /** Lifetime counters used by tasks, achievements and offers. */
  stats: Stats;
  /** Real-money purchases (for the spend summary and the minor spending cap). */
  purchases: PurchaseRecord[];
  /**
   * Age protections (sim/age.ts). `under18` is derived from `ageBand` once it
   * is known (and kept for older servers and saves); both only get stricter.
   */
  profile: { under18: boolean | null; ageBand?: import('./age').AgeBand | null };
  offers: { active: ActiveOffer[]; lastShown: Record<string, number>; bought: string[] };
  /**
   * `tierKeep[t - 1]`: the Keep level when tier `t` unlocked (save v22, balance audit CU-6). A tier's resources scale
   * by it, so claiming later, after a Keep upgrade, no longer multiplies them.
   */
  /**
   * `lastSeason` (save v24, P1-01): what the rollover granted from the season that just ended (every unlocked tier
   * not claimed by then, premium ones while the Scroll was owned), for the welcome-back summary.
   */
  pass: {
    season: number;
    points: number;
    premium: boolean;
    claimedFree: number[];
    claimedPremium: number[];
    tierKeep?: number[];
    /** P5-10: the season recap (`tiers` reached, `league` at the rollover, `raidsWon`/`stars` in the season when known). */
    lastSeason?: { season: number; granted: Cost; overflow: Cost; tiers?: number; league?: string; raidsWon?: number; stars?: number };
    /** P5-10 (save v24, optional): the counters as this season began, for the recap. */
    startStats?: { raidsWon: number; starsEarned: number };
  };
  /**
   * Save v24 (P1-21): when the Clan Keep reached its current level. A Bounty attack may use the fortress of the Keep
   * below only if it began before this moment (an upgrade that finished mid-battle). Absent on older villages.
   */
  keepReachedAt?: number;
  /** Save v24 (P3-07): the local day the daily drill last paid (sim/drill.ts). Absent: never. */
  drill?: { day: number };
  /** Save v24 (P5-08): the Keep levels whose seal was claimed (sim/seals.ts). Absent: none. */
  seals?: number[];
  /** Task periods; `dayIds`/`weekIds` are the tasks chosen when the period began (absent on older saves until the next roll). */
  tasks: { day: number; dayBaseline: Stats; dayClaimed: string[]; week: number; weekBaseline: Stats; weekClaimed: string[]; dayIds?: string[]; weekIds?: string[]; dayTargets?: Record<string, number>; weekTargets?: Record<string, number> };
  cosmetics: { owned: string[]; hallSkin: string };
  /** Achievement id -> number of tiers claimed. */
  achievements: Record<string, number>;
  /** `sandbox`: made or played in the testing sandbox (time skips, free test store); never moves to a server (save v14). */
  flags: { longWaitSeen: boolean; sandbox?: boolean };
  grove: GroveState;
  /** What a multiplayer server has already given this village (see sim/net.ts). */
  net: NetState;
  /** Guided first steps for new players. */
  tutorial: { step: number; done: boolean };
  /**
   * Shadow Trials: highest tier cleared (rewards are paid once per tier), the
   * alternate fortress chosen for the next tier, and the next tier if the last
   * attempt at it failed (which allows switching).
   */
  /** `alternateTier` (save v24, P3-06 review fix): the tier the alternate fortress applies to (absent: the next tier). */
  trials: { best: number; alternate?: number; failedTier?: number; alternateTier?: number };
  /**
   * A raid in progress (saved from the first deployment). If the app closes
   * mid-battle it is resolved on the next launch as if it had played out.
   */
  pendingBattle: PendingBattle | null;
  /** Free daily chest and visit streak. */
  daily: DailyState;
  /** League seasons settled most recently, newest last (chest = what was really added). */
  seasonLog: import('./ranks').SeasonReward[];
  /** Saved army presets for one-tap retraining (see sim/army.ts `trainPlan`). */
  armyPresets: ArmyPreset[];
  /** Clan Stipend (sim/stipend.ts, save v16): daily Jade payments left to claim, and the day the last one was claimed. */
  stipend: StipendState;
  /** The 28-day calendar (sim/calendar.ts, save v19). */
  calendar: CalendarState;
  /** The device's offset from UTC; task days roll at the player's midnight (sim/calendar.ts, save v19). */
  localTime?: { offsetMinutes: number; setAt: number };
  /**
   * Goal events (sim/goalEvents.ts): progress per occurrence, newest last (P5-01, save v24: was one slot, `goalEvent`,
   * reset whenever the key differed, so two overlapping goal events paid a ladder again on every switch). At most
   * `GOAL_PROGRESS_KEPT` entries; an occurrence that drops off has long ended and can no longer be attacked.
   */
  goalEvents: GoalEventState[];
  /**
   * Warrior Mastery (save v23, sim/mastery.ts): EXP per warrior type. Earned only while `features.mastery` is on
   * (off in the shipped data), so it stays empty in the live game.
   */
  mastery?: Record<string, number>;
  /** Hero Hall (save v23, sim/heroes.ts): the hero the player chose; read only while `features.heroChoice` is on. */
  hero?: { chosen?: string };
}

export interface CalendarState {
  /** Days of the current cycle claimed (0..27). */
  claimed: number;
  /** Local day index of the last claim; -1 = never. */
  lastDay: number;
  /** Full cycles finished. */
  cycles: number;
}

export interface StipendState {
  /** Daily payments still to claim (0 = no stipend). */
  left: number;
  /** Day index (pass days) of the last claim; -1 = never. A local day when `local` (P5-09), else a UTC day. */
  lastDay: number;
  /** P5-09 (save v24, optional): set by the first claim on the player's own day; absent = the old UTC day. */
  local?: boolean;
  /**
   * Jade still owed by the payments left (save v18). A stipend keeps the Jade it was sold with when
   * the price list changes (report section 5 step 6 lowered it from 20 to 12 a payment).
   */
  jade: number;
}

/** Progress in one goal event occurrence (`key` = schedule id + repeat number). */
export interface GoalEventState {
  key: string;
  /** Best result so far: stars and destruction (bounty), or the count reached (counting goals). */
  best: number;
  bestDestruction: number;
  /** Ladder steps already paid (indexes into the event's `ladder`). */
  claimed: number[];
}

/** A saved army: troop counts to refill to. */
export interface ArmyPreset {
  name: string;
  army: Record<string, number>;
}

export interface DailyState {
  /** Day index (pass days) the chest was last opened; -1 = never. A local day when `local` (P5-09), else a UTC day. */
  lastDay: number;
  /** P5-09 (save v24, optional): set by the first claim on the player's own day; absent = the old UTC day. */
  local?: boolean;
  /** Current step on the streak ladder (0 before the first chest). */
  step: number;
  /** Free skips left this week, and the week they belong to. */
  skipsLeft: number;
  skipWeek: number;
  /** Recent chests, newest last. */
  /** `streakJade`: the streak step's own Jade in that chest (save v18). */
  history: { day: number; outcome: string; step: number; grants: Cost; overflow?: Cost; streakJade?: number }[];
  /**
   * Economy E18 (save v22): mixed into the next chest's draw and rolled with fresh entropy at every claim, so the
   * outcomes of future days cannot be read from the village seed (re-creating a village to fish for a lucky one).
   */
  salt?: number;
}

export interface NetState {
  /** Server account these markers belong to (reset when it changes). */
  playerId: string | null;
  /** Real raids from the server applied up to this time. */
  defensesSince: number;
  /** Server donation ids already added to the Grove Lodge. */
  donations: string[];
  /** Server Grove Raid weeks whose chest was collected. */
  raidWeeks: number[];
  /** Gang Wars whose chest was collected (step 65; the latest few). */
  gangWars: string[];
}

export interface ChatMessage {
  at: number;
  /** Member index, or -1 for the player. */
  from: number;
  text: string;
  kind: 'chat' | 'request' | 'donation' | 'system';
}

export interface BotRequest {
  id: string;
  at: number;
  member: number;
  troop: string;
  /** Housing space requested and donated so far. */
  size: number;
  donated: number;
}

export interface GroveRaidState {
  week: number;
  /** Player's attacks: target enemy base index and stars won. */
  attacks: { target: number; stars: number; destruction: number; at: number }[];
  paidOut: boolean;
  result: { ours: number; theirs: number; outcome: 'win' | 'draw' | 'loss' } | null;
}

export interface GroveState {
  joined: boolean;
  seed: number;
  joinedAt: number;
  xp: number;
  chat: ChatMessage[];
  /** Bot activity has been generated up to this time. */
  processedAt: number;
  requests: BotRequest[];
  myRequest: { at: number; chunks: number } | null;
  reinforcements: Record<string, number>;
  /**
   * The level each donated troop type was given at (it fights at that level,
   * not the receiver's research). Donations of one type at different levels
   * keep the lower level, so a donation never fights above what was given.
   */
  reinforcementLevels: Record<string, number>;
  raid: GroveRaidState | null;
  raidHistory: { week: number; ours: number; theirs: number; outcome: 'win' | 'draw' | 'loss'; reward: Cost }[];
  prepOfferWeek: number;
  /** Every Grove Raid up to and including this week has been paid out. */
  settledWeek: number;
}

/**
 * Lifetime counters. `upgradesDone` and `troopsTrained` count finished work
 * (cancelled timers never count), so tasks cannot be farmed by start-and-cancel.
 */
export type StatKey = 'collectedAcorns' | 'collectedDew' | 'upgradesStarted' | 'upgradesDone' | 'troopsTrained' | 'raidsWon' | 'starsEarned' | 'obstaclesCleared' | 'moonstonesSpent' | 'donations' | 'researchDone' | 'trialsCleared' | 'defensesFaced' | 'defensesWon' | 'rematchesWon' | 'raidDestruction' | 'timedUpgradesDone' | 'drillsDone' | 'raidsAbandoned' | 'raidsThreeStar' | 'stakesWon' | 'goalSteps' | 'gauntletLadders' | 'chestsOpened';
export type Stats = Record<StatKey, number>;
/**
 * `defensesFaced`/`defensesWon`: raids against the village and the ones it held (no stars lost); `rematchesWon`: won
 * "settle the score" rematches; `raidDestruction`: summed destruction % of settled raids (save v16).
 * `timedUpgradesDone` (save v24, P1-08): finished upgrades that took a builder's time (instant wall levels do not).
 * A key added after v24 is filled on every load (`repairStats` in save.ts), so it needs no further bump.
 */
export const STAT_KEYS: readonly StatKey[] = ['collectedAcorns', 'collectedDew', 'upgradesStarted', 'upgradesDone', 'troopsTrained', 'raidsWon', 'starsEarned', 'obstaclesCleared', 'moonstonesSpent', 'donations', 'researchDone', 'trialsCleared', 'defensesFaced', 'defensesWon', 'rematchesWon', 'raidDestruction', 'timedUpgradesDone', 'drillsDone', 'raidsAbandoned', 'raidsThreeStar', 'stakesWon', 'goalSteps', 'gauntletLadders', 'chestsOpened'];
export function emptyStats(): Stats {
  return Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Stats;
}

export interface PurchaseRecord {
  id: string;
  productId: string;
  usd: number;
  at: number;
  /** What was delivered (save v16): offers scale with the Keep and storage, so a refund takes back this, not the catalog contents. */
  grants?: Cost;
  /** Clan Stipend (save v20): the payments and Jade this purchase added to the stipend. */
  stipend?: { payments: number; jade: number };
  /**
   * Season Scroll (save v20): what the premium claims made under this purchase gave (resources
   * as granted, looks that were new), so a refund takes back the rewards and not only the track.
   */
  premium?: { granted: Cost; skins: string[] };
  /** Refunded (save v20): exactly what the refund took, so a reversed refund gives back exactly that. */
  refund?: PurchaseRefund;
}

export interface PurchaseRefund {
  /** Resources taken (what was not there any more became a debt). */
  took: Cost;
  /** Stipend payments and owed Jade removed. */
  stipend?: { payments: number; jade: number };
  /** Looks taken back. */
  skins: string[];
  /** The premium Scroll was switched off (this season's). */
  premium: boolean;
  /** Premium tiers whose claims were cleared (so a new Scroll this season can claim them again). */
  claimedPremium: number[];
}

export interface ActiveOffer {
  id: string;
  shownAt: number;
  expiresAt: number;
}

// ---- Balance data (loaded from src/data/*.json) ----

export interface LevelDef {
  level: number;
  cost: Cost;
  buildSeconds: number;
  hp: number;
  ratePerHour?: number;
  storage?: Cost;
  /** Army Camp capacity. */
  housing?: number;
  /** Training Dojo: how many times faster than the base training time warriors train. */
  trainingSpeed?: number;
  /** Damage per shot for defenses and traps. */
  damage?: number;
  /** Grove Lodge: housing space for donated troops. */
  reinforcement?: number;
  /** Counter buildings: values that override the building's base `effect` at this level. */
  effect?: Partial<BuildingEffect>;
}

/**
 * A defensive counter's rule (buildings.json `effect`, per-level overrides in
 * `levels[].effect`). Each kind answers one family of warrior abilities.
 */
export interface BuildingEffect {
  kind:
    | 'reveal_line' | 'shorten_disables' | 'anti_heal' | 'ground_flyers' | 'counter_artillery'
    // Content batch 2026-11-14: the fifteen non-live counters (`planned.json`, sim/battle/previewCounters.ts).
    // No live building carries these kinds, so live battles never reach their code.
    | 'spin_aoe' | 'extinguish' | 'detect_underground' | 'regrow_wall' | 'beast_decoy' | 'reflect_projectiles'
    | 'smother_splash' | 'focus_aura' | 'instant_retarget' | 'no_projectile_aoe' | 'sleep' | 'line_crush'
    | 'arrival_stun' | 'no_revive' | 'absorb_lightning';
  /** Tiles from the building's centre the effect reaches. */
  radius?: number;
  /** reveal_line: seconds a warrior stays lit. ground_flyers: seconds a flyer stays grounded. */
  seconds?: number;
  /** reveal_line: extra damage lit warriors take. */
  vulnerablePct?: number;
  /** shorten_disables: share of a jam's remaining time removed, and repairs per battle. */
  pct?: number;
  uses?: number;
  /** anti_heal: healing cut, and the cut to heal/haste/resist auras and shelter shields. */
  healCutPct?: number;
  auraCutPct?: number;
  /** ground_flyers: seconds a flyer can't be grounded again after breaking free. */
  immuneSeconds?: number;
  /** counter_artillery: preferred targets are warriors with at least this attack range. */
  prefersBeyond?: number;
  // ---- Content batch 2026-11-14 (non-live counters; see sim/battle/previewCounters.ts) ----
  /** spin_aoe: hits ground warriors only. */
  groundOnly?: boolean;
  /** extinguish: burning and poison on buildings in reach end this many seconds after they are first doused. */
  burnMaxSeconds?: number;
  /** extinguish: firebomb (burn) area cut; smother_splash: splash damage cut on buildings in reach. */
  splashCutPct?: number;
  /** extinguish: extra damage chained lightning deals to buildings standing on the wet ground. */
  conductPct?: number;
  /** detect_underground, arrival_stun: seconds a warrior is stunned (once per warrior per building kind). */
  stunSeconds?: number;
  /** detect_underground: unseen walkers within this many tiles are revealed. */
  revealRadius?: number;
  /**
   * The troop types an effect singles out: the diggers (detect_underground), the beasts lured
   * (beast_decoy), the climbers who can't climb it (regrow_wall), the dashers a spotter calls
   * (instant_retarget), the movers gravel stuns (arrival_stun), the lightning a rod absorbs (absorb_lightning).
   */
  troops?: string[];
  /** beast_decoy: birds that swerve away from targets within `radius`; flammable: burn damage on it ×. */
  scaresBirds?: boolean;
  birds?: string[];
  burnMultiplier?: number;
  /** regrow_wall: share of max HP regrown per second; wall-breaking multipliers count this share of their bonus. */
  regenPctPerSecond?: number;
  wallMultDamp?: number;
  noClimb?: boolean;
  /** reflect_projectiles: every `every`-th projectile flies back, with `reflectPct` of its damage. */
  every?: number;
  reflectPct?: number;
  /** smother_splash: planted charges defused per battle. */
  defuses?: number;
  /** focus_aura: what the covered defenses ignore ('taunt', 'decoy'). */
  ignores?: string[];
  /** no_projectile_aoe: ends smoke clouds whose centre is in reach. */
  clearsSmoke?: boolean;
  /** sleep: each warrior can be put to sleep once. */
  oncePerTarget?: boolean;
  /** line_crush: the lane's width and length in tiles. */
  width?: number;
  length?: number;
  /** absorb_lightning: absorbed damage needed to fire back (share of the rod's max HP), and the share fired back. */
  capacity?: number;
  returnPct?: number;
}

export type TargetLayer = 'ground' | 'air' | 'both';

export interface CombatDef {
  targets: TargetLayer;
  range: number;
  minRange?: number;
  fireIntervalTicks: number;
  splashRadius?: number;
  projectile: string;
  projectileSpeed: number;
}

export interface TroopLevelDef {
  level: number;
  hp: number;
  damage: number;
  /** Training cost per troop at this level. */
  cost: Cost;
  /** What researching this level costs (absent on level 1). */
  research?: { cost: Cost; seconds: number };
}

export interface TroopDef {
  name: string;
  description: string;
  housing: number;
  attackIntervalTicks: number;
  range: number;
  /** Tiles per tick. */
  speed: number;
  air: boolean;
  prefers: 'any' | 'defense' | 'storage' | 'walls' | 'breach' | 'support';
  ignoresHedges: boolean;
  trainSeconds: number;
  barracksLevel: number;
  unlockKeep?: number;
  levelCapOffset?: number;
  levels: TroopLevelDef[];
  projectile?: string;
  projectileSpeed?: number;
  splashRadius?: number;
  /** Special action the troop performs on reaching a valid target (see BattleDef.sabotage). */
  ability?: string;
  /** Data-driven warrior mechanics; all durations are battle ticks. */
  kit?: WarriorKit;
  /** How many times one troop can use its ability per battle. */
  abilityCharges?: number;
}

export interface WarriorKit {
  extraTargets?: number;
  radius?: number;
  secondaryDamage?: number;
  every?: number;
  hitMultiplier?: number;
  dashSpeed?: number;
  firstHitMultiplier?: number;
  poisonTicks?: number;
  poisonFraction?: number;
  shred?: number;
  durationTicks?: number;
  jamTicks?: number;
  jamTargets?: number;
  disarm?: boolean;
  chargeDelay?: number;
  chargeMultiplier?: number;
  stunTicks?: number;
  wallMultiplier?: number;
  openWalls?: boolean;
  /** 'rally' (heroes, report section 5 step 8): allies near the source deal `strength` more damage for `durationTicks` after its first hit. */
  aura?: 'heal' | 'haste' | 'veil' | 'resist' | 'splash' | 'taunt' | 'rally';
  strength?: number;
  cooldownTicks?: number;
  revive?: number;
  shelter?: number;
  shieldTicks?: number;
  summons?: number;
  summonShare?: number;
  stealth?: boolean;
  decoyTicks?: number;
  smokeMultiplier?: number;
  teleport?: boolean;
  trapImmune?: boolean;
  critChance?: number;
  critMultiplier?: number;
  rageMultiplier?: number;
  burnTicks?: number;
  burnFraction?: number;
  suicide?: boolean;
  defenseSlow?: number;
  /**
   * Rally (balance audit RM-3 design question, content batch 2026-11-14): true = the Rally starts on the hero's
   * first hit of the battle only. Absent (today's behaviour, no rules change) = it re-arms on every new target.
   */
  oncePerBattle?: boolean;
  /**
   * Non-live heroes (content batch 2026-11-14, sim/battle/heroAbilities.ts): the ability their first hit starts,
   * once per battle. bulwark: troops within `radius` of the hero and inside its forward cone (`coneCos`, the cosine
   * of the half-angle) take `strength` less damage from defense fire for `durationTicks`. squall: every flyer moves
   * `pushTiles` toward its target and takes `strength` less damage from defenses for `durationTicks`. inner_calm:
   * every warrior on the field heals `heal` of its max HP and ignores the next trap, splash hit or stun.
   */
  /** SIM_RULES 11: with `cooldownTicks`, a hero ability re-arms that long after it starts (next new target). */
  heroAbility?: 'bulwark' | 'squall' | 'inner_calm';
  coneCos?: number;
  pushTiles?: number;
  /** SIM_RULES 11 (Squall): ground warriors take this share of the flyers' damage cut (absent = none). */
  groundShare?: number;
  heal?: number;
}

/** A tactical ability the attacker places on the map (Smoke Bomb). */
export interface SmokeBombDef {
  name: string;
  description: string;
  /** Radius of the cloud, in tiles. */
  radius: number;
  /** How long the cloud lasts, in ticks. */
  durationTicks: number;
  /** A defense's range against a troop inside the cloud is multiplied by this... */
  rangeFactor: number;
  /** ...but never drops below this many tiles (defenses are never fully blind). */
  minTargetRange: number;
  /** Charges per battle: base + 1 per `housingPerCharge` housing in the army, up to `maxCharges`. */
  baseCharges: number;
  housingPerCharge: number;
  maxCharges: number;
}

export interface SabotageDef {
  /** How close (tiles from the footprint edge) the troop must get. */
  rangeTiles: number;
  /** How long a sabotaged defense stays silent, in ticks. */
  disableTicks: number;
  /** After it recovers, how long it cannot be sabotaged again, in ticks. */
  immunityTicks: number;
}

export interface BattleDef {
  /** Heroes (report section 5 step 8, SIM_RULES 5): troop-shaped, never trained, one per battle from `unlockKeep`. */
  heroes?: Record<string, TroopDef & { unlockKeep: number }>;
  /**
   * Rules 8/10 hooks, none set in shipped data (P4-10, BNL-10; tests/gameplay/battle/rules10-hooks.test.ts): walls' health
   * multiplier; defenses packed together fire slower (`crowding`); each defense shot varies by up to +-`damageSpread`.
   */
  wallHp?: number;
  crowding?: { radius: number; slow: number; max: number };
  damageSpread?: number;
  warriorRules: {
    supportIntervalTicks: number;
    /** P4-01: share of its damage a support warrior in position strikes with (absent or 0: it never strikes). */
    supportStrike?: number;
    /** A support troop tries this many of the nearest allies for one it can reach without breaking a wall. */
    supportAllyTries: number;
    defaultAuraRadius: number;
    abilityCooldownTicks: number;
    shieldCooldownTicks: number;
    shieldMaximumDamage: number;
    teleportDistance: number;
    summonOffset: number;
    decoyHpMultiplier: number;
  };
  ticksPerSecond: number;
  durationSeconds: number;
  starThresholds: { destruction: number; full: number };
  /** Rules 10: countable buildings that fall within `windowTicks` of each other form a wreck chain (`BattleResult.bestChain`). */
  chain?: { windowTicks: number };
  deployMarginTiles: number;
  hedgePathCost: number;
  maxReplays: number;
  scoutFeeByHall: number[];
  generatedLootByHall: { min: number; max: number }[];
  lootShares: { storage: number; collector: number; hall: number };
  catapultSpread: number;
  deploySpread: number;
  /** When an attack counts as a close call (shown after the battle, only if true). */
  closeCall: { starMargin: number; hallHpFraction: number; buildingsLeft: number; perfectMinDestruction: number };
  /** Tactical abilities, keyed by the id used in deployments (`Deployment.troop`). */
  abilities: { smoke_bomb: SmokeBombDef };
  sabotage: SabotageDef;
  /** Tempering (sim/battle/temper.ts): continuous re-shaping of the defences, chosen by the owner. */
  temper?: TemperDef;
  /** Infiltration Points (sim/battle/infiltration.ts): where warriors may enter, and how many each path hides. */
  infiltration: {
    /** Points per base (out of 8 compass approaches). */
    points: number;
    /** How far in from the map edge each approach is anchored. */
    insetTiles: number;
    /** Tiles from a point's centre that count as that point. */
    radius: number;
    /** Each point hides 1/minPoints of the army's housing, so a full army needs this many points. */
    minPoints: number;
    /** Every point hides at least this much housing (keeps tiny early armies simple). */
    minCover: number;
  };
}

export interface NamesDef {
  placeFirst: string[];
  placeSecond: string[];
  playerFirst: string[];
  playerSecond: string[];
  /** Named rival clans that front generated opponents (report section 5 step 8, growth 5 and 12). */
  rivalClans?: RivalClan[];
}

export interface RivalClan {
  id: string;
  name: string;
  leader: string;
  bio: string;
  /** A line the leader throws at whoever scouts one of the clan's outposts (shown with the bio; fiction, like the bio). */
  taunt?: string;
}

export interface BuildingDef {
  name: string;
  description: string;
  size: number;
  category: BuildingCategory;
  produces?: ResourceKind;
  inShop: boolean;
  combat?: CombatDef;
  /** Defensive counter rule (see BuildingEffect). */
  effect?: BuildingEffect;
  /** Forest obstacles: what clearing costs and the Moonstones it gives. */
  clear?: { cost: Cost; seconds: number; moonstones: number };
  /** P3-03: the longest one of its levels takes to build (else `economy.buildSecondsCap`). */
  buildCapSeconds?: number;
  levels: LevelDef[];
}

export interface BuildingLimit {
  count: number;
  maxLevel: number;
}

export interface HallLevelDef {
  level: number;
  /** Highest troop level that can be researched at this hall level. */
  troopLevelCap: number;
  /** How many troop researches can run at the same time. */
  researchLanes: number;
  limits: Record<BuildingType, BuildingLimit>;
}

export interface StartingBuilding {
  type: BuildingType;
  x: number;
  y: number;
  level: number;
}

export interface EconomyDef {
  /** What players call each resource (messages from the sim; the HUD has its own labels). */
  resourceNames: Record<ResourceKind, string>;
  /**
   * Either-currency defences (balance audit 2026-11-08): buildings of these categories may be paid in Provisions
   * instead of Coins, one for one (`place`/`upgrade` with `pay: 'dew'`), so a defender's idle Provisions build walls.
   */
  provisionsPayable?: string[];
  /** P4-10 (BNL-11): the Hero Hall level each hero needs to be chosen, by the heroes' unlock order (not live). */
  heroHallLevels?: number[];
  /** P3-03: the longest any level takes to build, unless the building names its own `buildCapSeconds`. */
  buildSecondsCap?: number;
  /**
   * P2-14 (built-not-live opportunity 4): the garrison crew. That many builds at a time of the `garrisonCategories`
   * (defense, trap and support: every counter) take no Village Artisan. Free and never sold. Absent or 0: as before.
   */
  garrisonCrew?: number;
  mapSize: number;
  /**
   * A layout must leave attackers a way in (sim/entryRoom.ts): at least `approaches` of the eight compass
   * approaches keep a deployable tile within `tiles`. Absent: no such rule.
   */
  entryRoom?: { tiles: number; approaches: number };
  startingResources: Resources;
  startingLayout: StartingBuilding[];
  /** Report section 5 step 8 (art F13): decor around the Keep in a new village (movable; skipped where it does not fit). */
  startingDecor?: { type: BuildingType; x: number; y: number }[];
  collectorHoursCap: number;
  raidableStoredFraction: number;
  raidableUncollectedFraction: number;
  cancelRefundFraction: number;
  welcomeBackMinAwaySeconds: number;
  /** Full armies that may wait in the training queue on top of a full army in the camps. */
  queuedArmies: number;
  /** Share of a dismissed ready warrior's training cost given back (storage permitting). */
  dismissRefundFraction: number;
  /** Most warriors one Train command queues, and how many armies can be saved as presets. */
  maxTrainBatch: number;
  maxArmyPresets: number;
  collectBubbleMinFraction: number;
  minCollectAmount: number;
  builderHutCosts: number[];
  obstacles: { count: number; kinds: string[]; keepClearRadius: number };
  /**
   * Multiplier on the Coins and Provisions in fixed rewards (league chests, Grove
   * Raid chests) by the player's Keep level, so a reward is worth
   * about the same share of progress at every hall. Data amounts are for 1.0.
   */
  rewardScaleByHall: number[];
}

export interface LeagueDef {
  id: string;
  name: string;
  min: number;
  /** P5-06: the look the first season finished in this league gives (`cosmetics.json`, earned), once. */
  look?: string;
  /** Monthly chest; Coins and Provisions are scaled by `rewardScaleByHall`. */
  chest: Cost;
  /** Extra loot for a won attack in this league (paid in full at 3 stars, a third per star). */
  winBonus: Cost;
  /**
   * P2-09 (DEF-10): a share of the attacker's Keep's lowest generated raid loot (`battle.generatedLootByHall[keep-1].min`)
   * in Coins and Provisions; the bonus is the larger of this and `winBonus`, per resource, x stars/3. Absent: 0.
   */
  winBonusShare?: number;
}

/** Settings for the hidden Attack and Base Ratings (ranks.json `rating`). */
export interface RatingDef {
  initial: number;
  initialRd: number;
  minRd: number;
  /** Each rated battle multiplies the rating deviation by this (it settles). */
  rdShrinkPerBattle: number;
  /** Rating deviation added per day without a rated battle (uncertainty grows while away). */
  rdGrowthPerIdleDay: number;
  /** β: rating points one Keep level of power is worth. */
  powerWeight: number;
  /** Beast Mode GT-12: the Keep weight on the Power board only (`boardPower`); default `powerWeight`. */
  boardPowerWeight?: number;
  /** K at the starting deviation, and once fully settled. */
  kNew: number;
  kSettled: number;
  /** A battle's score: starWeight × stars/3 + destructionWeight × destruction. */
  starWeight: number;
  destructionWeight: number;
  /** Matchmaking aims for this expected score. */
  matchTarget: number;
  /** A base whose layout moved by more than this share starts its Base Rating over. */
  layoutResetShare: number;
  /** Most honor a defender can lose in one UTC day. */
  defenderDailyHonorLossCap: number;
  /** Rated attacks needed to appear on the Power Ranking. */
  powerBoardMinBattles: number;
}

export interface RanksDef {
  startingTrophies: number;
  /**
   * `perTrophyBelow` (balance audit 2026-11-08, staked honor): against a base with less honor than the attacker, the
   * gain falls by this much per point of difference, down to nothing (`min` holds only at or above the attacker's honor).
   */
  attackWin: { base: number; perTrophyDiff: number; min: number; max: number; perTrophyBelow?: number };
  attackLoss: { base: number; perTrophyDiff: number; min: number; max: number };
  matchTrophyRange: number;
  seasonResetFloor: number;
  /**
   * Exploit audit XPL-03 (P1-13): at most this many ended seasons pay their league chest when a village catches
   * up (the war has `settleWeeksMax`). Older ones still soften honor but pay nothing, and the loop no longer runs
   * once per forged month. Absent: every season pays.
   */
  seasonCatchUpMax?: number;
  leagues: LeagueDef[];
  /**
   * Generated opponents and bot raiders are picked by trophies. Strength is
   * measured in Keep levels: `trophies / trophiesPerHall`, so hall
   * h covers strength [h-1, h). The fractional part sets how close the base's
   * buildings are to that hall's caps.
   */
  matchmaking: {
    trophiesPerHall: number;
    /** Random spread of an opponent's strength around yours (hall levels). */
    strengthJitter: number;
    /**
     * Beast Mode GT-08: at the top Keep, the most an honor-driven match lifts the base toward its caps (0..1). Attackers
     * there are capped at Keep 15 strength, so honor kept pulling them to maxed bases (the Keep 15 cliff).
     */
    topKeepMaxBias?: number;
    /** Opponents are kept within these many hall levels below / above yours. */
    hallsBelow: number;
    hallsAbove: number;
    /** Random spread of an opponent's trophies around its strength. */
    trophyJitter: number;
    /** Opponents are at least the attacker's earned strength (Keep and research) minus this many hall levels. */
    powerSlack: number;
    /** `powerSlack` per own Keep (index 0 = Keep 1); a Keep past the table uses `powerSlack`. */
    powerSlackByKeep?: number[];
    /**
     * P2-10 (DEF-12): extra slack per consecutive lost raid (`perLoss`, up to `max`), reset by a win; only raids that
     * deployed at least `minDeployShare` of the army's housing count (`lossStreakSlack` in sim/matchmaking.ts).
     */
    lossStreakSlack?: { perLoss: number; max: number; minDeployShare: number };
    /** P4-07 (CMB-08): rival clans' home layouts for raid bases from `fromKeep`, and each layout's level-bias offset. */
    layouts?: { fromKeep: number; clanHome: Record<string, string[]>; biasOffset: Record<string, number> };
    /** Earned strength reads research behind the caps as earlier Keeps, but never more than this many below the own Keep (design re-audit). */
    researchFloorKeeps?: number;
    /**
     * Exposure targeting (balance audit 2026-11-08): online, a village raided within these hours is offered after
     * every village that was not, longest-ago first, so the richest village is not farmed by everyone in turn.
     */
    exposureHours?: number;
  };
  /** Hidden matchmaking ratings (roadmap Phase 3, sim/rating.ts). */
  rating: RatingDef;
  /** Loot multiplier when the target's Keep is lower than the attacker's (index = difference). */
  lootPenaltyByHallDiff: number[];
  /** The same when the target's Keep is higher (index = difference; balance audit 2026-11-08: lagging a Keep behind no longer pays). */
  lootPenaltyUpByHallDiff?: number[];
  /**
   * Share of a lost defence's honor the defender loses (balance audit 2026-11-08, staked honor; 1 before). At 0 being
   * raided costs no honor, and honor counts how well a player raids and holds, not how often they were farmed.
   */
  defenseHonorLossShare?: number;
}

export interface RaidsDef {
  newPlayerShieldHours: number;
  /**
   * Exploit audit XPL-02 (P1-12): how long after a battle could have ended its result is still accepted (an
   * interrupted battle settles on the next launch). A record dated earlier than now − battle length − this is
   * refused, so a past Bounty Hunt, rematch or Alliance War cannot be attacked later. Absent: no lower bound.
   */
  battleResumeHours?: number;
  /** Shield after a raid, by destruction (highest tier reached wins). */
  shieldTiers: { destruction: number; hours: number }[];
  /**
   * Bot raids are scheduled on the real clock: each slot of `slotMinutes`
   * (counted from the Unix epoch) holds a raid with `chancePerSlot`, at a time
   * fixed by the village seed. A raid lands if the game was closed then and no
   * shield was up, so how often the player checks in does not matter.
   */
  slotMinutes: number;
  chancePerSlot: number;
  /** No raid in the first minutes after closing the game. */
  graceMinutes: number;
  /** Safety cap on raids simulated in one catch-up. */
  maxRaidsPerCatchUp: number;
  /** P3-12 (PLY-11): a village's first attack does not end its shield (`sim/shield.ts`). */
  firstAttackKeepsShield?: boolean;
  maxDefenseLog: number;
  /** Bot army make-up by attacker hall level: share of housing per troop. */
  botArmyMix: Record<string, number>[];
  /**
   * P2-03 (DEF-05): alternate raider armies per Keep (index = the raider's Keep - 1), beside `botArmyMix` (today's
   * line): an air raid and a shadow and siege raid. `attackerFor` picks one of the line and these by the raid's seed.
   */
  raiderMixes?: Record<string, number>[][];
  /** Most of each resource raiders can take from storages, by the defender's hall level. */
  storageLootCapByHall: number[];
  /** The first `count` bot raids a village faces bring `housingShare` of a full army, `levelsBelowCap` levels under the research cap. */
  newPlayerRaids?: { count: number; housingShare: number; levelsBelowCap: number };
  /**
   * A bot raid held to 0 stars pays this share of the Keep's lowest raid loot (storage-capped; what did not fit is
   * reported). `perStar` (P2-01): every star denied pays a third of it, so each defence level earns something.
   * `uncapped` is a lab hook live data never sets.
   */
  defenseWin?: { shareOfRaidLoot: number; perStar?: boolean; uncapped?: boolean };
  /** P2-01 (DEF-01): the share of what it broke open a bot raider carries home, by stars won (index 0-3). */
  carryByStars?: number[];
  /** P2-02 (DEF-04): bot raiders come from the defender's Keep (strength Keep+lo to Keep+hi), not from honor. */
  raiderMatch?: { lo: number; hi: number };
  /** Beast Mode GT-05: from a defender Keep on, simulated raiders are drawn from these offsets instead (latest entry that applies). */
  raiderMatchByKeep?: { fromKeep: number; lo: number; hi: number }[];
  /** Lab only (`tools/balance`): model villages are laid out on a generated base; live data never sets these. */
  labAutoLayout?: boolean;
  labWalls?: boolean;
  /** Rules 10 hook, not set in shipped data (P4-10, BNL-10): an attack carries this share of its loot by stars won. */
  attackCarryByStars?: number[];
  /** Settle-the-score rematches against a bot raider's base (sim/rematch.ts). */
  rematch?: { windowHours: number; shareOfRaidLoot: number; /** P2-07: share of what the raid took a three-star rematch pays back (x stars/3). Absent: 0. */ recoverShare?: number };
  /**
   * Exhausted stores (balance audit 2026-11-08): each raid the village lost (1+ star) in the last `windowHours`
   * multiplies what the next raider can take by `factor`.
   */
  exhaustion?: { windowHours: number; factor: number };
  /**
   * Diversity carries more (balance audit 2026-11-08): a won raid's loot is carried at
   * `minShare + (1 - minShare) x min(1, D / fullAt)`, D the Gini-Simpson diversity of the warriors fought by role
   * (housing shares; 0 for one role, 0.9 for ten equal ones).
   */
  diversity?: { minShare: number; fullAt: number; /** P2-15: the carry is full while the village can train fewer roles than this (absent: always applies). */ fullBelowRoles?: number };
  /**
   * Declared stakes (balance audit 2026-11-08, opt-in): before a raid the attacker may declare a star count from
   * `byStars`; reaching it carries the loot times its multiplier, missing it carries nothing and a real defender keeps
   * the loot. Without a declaration the loot is carried as before.
   */
  /** `minKeep` (Beast Mode GT-10): the first Keep a stake can be declared at. */
  stakes?: { byStars: Record<string, number>; minKeep?: number };
  /**
   * P5-03 (RET-11): one contract a UTC day, the same for everyone (`contractFor`): what a won raid carries home that
   * day, never the battle. `list[day mod length]`.
   */
  contracts?: { list: ContractDef[] };
  /** Rules 10: the extra share of its loot a raid carries for its longest wreck chain (the highest `count` reached; `chainMultiplier`). */
  chain?: { steps: { count: number; bonus: number }[] };
  /** P5-03: a raid carries at most this many times its plain loot (contract x stake x diversity x chain x event bonus). */
  carryCap?: number;
}

/** A daily contract (P5-03): `rival` (outposts of `clan`), `stakes` (a met declared stake), `diversity` (diversity counts double), `threeStar`. */
export interface ContractDef {
  id: string;
  name: string;
  text: string;
  kind: 'rival' | 'stakes' | 'diversity' | 'threeStar';
  clan?: string;
  /** Extra share of the loot when the contract is met (not used by `diversity`). */
  bonus?: number;
}

export interface PackDef {
  id: string;
  name: string;
  usd: number;
  moonstones: number;
}

export interface StoreDef {
  currency: string;
  packs: PackDef[];
  skipCurve: [number, number][];
  /** Finishing army training (before the Keep scale); defaults to `skipCurve`. */
  trainingSkipCurve?: [number, number][];
  topUpCurve: [number, number][];
  /** Amounts are divided by this (per Keep, 1-15) before `topUpCurve` prices them (tools/balance/topup.mjs). */
  topUpScaleByHall: number[];
  /** Multiplies the time price of finishing army training with Jade (per Keep, 1-15; tools/balance/topup.mjs). */
  trainingSkipScaleByHall: number[];
  minorMonthlyCapUsd: number;
  /**
   * The id each product has in App Store Connect and the Play Console, by the
   * game's own product id (pack ids, `pass.productId`, offer `productId`). The
   * game's ids stay stable (they are in saves); only these change with a new
   * store listing. A product missing here uses its own id.
   */
  storeProductIds?: Record<string, string>;
  /** Clan Stipend (sim/stipend.ts): a consumable that adds `payments` daily Jade payments, one claimable per day. */
  stipend?: { id: string; name: string; usd: number; payments: number; jadePerPayment: number };
}

export type OfferTrigger = 'first_long_wait' | 'all_builders_busy' | 'grove_raid_soon' | 'heavy_defense_loss' | 'keep_reached';

export interface OfferRule {
  id: string;
  trigger: OfferTrigger;
  title: string;
  description: string;
  productId: string;
  usd: number;
  contents: Cost;
  durationHours: number;
  oncePerAccount: boolean;
  cooldownHours: number;
  /** Do not show this offer to brand-new players. */
  minAccountHours?: number;
  /** Never shown again (its product still delivers a purchase made before). */
  retired?: boolean;
  /** Not shown before this offer has been shown or bought, while that one can still appear (the Starter Pack first). */
  afterOffer?: string;
}

export interface OffersDef {
  durationHoursMin: number;
  durationHoursMax: number;
  maxPerSession: number;
  rules: OfferRule[];
}

export interface PassReward extends Cost {
  skin?: never;
}

export interface TaskTemplate {
  id: string;
  text: string;
  stat: StatKey;
  base: number;
  perHall: number;
  /** Star/win tasks: raids assumed in the period; the target follows the recent star or win rate (sim/pass.ts). */
  adaptive?: number;
  /** P1-08: a collect task's target is this share of the village's own daily collector output (base/perHall the floor). */
  ofDailyProduction?: number;
}

export interface PassDef {
  name: string;
  epoch: number;
  seasonDays: number;
  pointsPerTier: number;
  productId: string;
  usd: number;
  premiumBuildSpeedBonus: number;
  /** The premium Scroll is not sold in the last days of a season (too few tiers left to earn). */
  noSaleLastDays?: number;
  /** ...unless the player has already unlocked this many tiers (they get them at once). */
  noSaleUnlessTiers?: number;
  /** How star/win task targets follow recent raids. */
  adaptiveTasks?: { recentRaids: number; minRecent: number; minExpected: number };
  tiers: { tier: number; free: Cost & { skin?: string }; premium: Cost & { skin?: string } }[];
  /** P1-02: the season's look, by season number modulo the list (a tier's `skin` stands for it). */
  seasonSkins?: string[];
  /** P1-02: Jade for a look tier when the buyer already owns this season's look. */
  repeatJade?: number;
  /** P1-05: how the value estimate reads the player's pace, and when it stops converting supplies to Jade. */
  estimate?: { defaultPace: number; minDaysForPace: number; guardPackMultiple: number };
  /** P1-03: past the last tier, every `everyPoints` pay `reward` (resources only, Keep-scaled), at most `maxPerSeason`. */
  bonus?: { everyPoints: number; reward: Cost; maxPerSeason: number };
  dailyTaskPoints: number;
  weeklyChallengePoints: number;
  dailyTasks: TaskTemplate[];
  weeklyChallenges: TaskTemplate[];
  weeklyCount: number;
  /** P5-10: twelve season names; season n is `seasonNames[n mod 12]` (Scroll and league seasons alike). */
  seasonNames?: string[];
}

export interface SkinDef {
  id: string;
  name: string;
  moonstones: number;
  passOnly?: boolean;
  /** Only from the 28-day calendar (never sold). */
  calendarOnly?: boolean;
  /** P5-01/P5-06: earned in play (a festival ladder, a season, a Trial tier, a calendar cycle, a chest milestone); never sold. */
  earned?: boolean;
  /** Can be bought from this Keep level (report section 5 step 6: a look to aim for at each stage). */
  minKeep?: number;
  cap: string;
  spots: string;
}

export interface AchievementDef {
  id: string;
  name: string;
  text: string;
  /** A counter, or (P5-05) a value read from the village: calendar days claimed, warriors unlocked, looks owned, tower kinds tempered. */
  stat: StatKey | 'hallLevel' | 'calendarDays' | 'warriorsUnlocked' | 'looksOwned' | 'towerTypesTempered';
  tiers: [number, number][];
}

export interface SocialDef {
  membersMin: number;
  membersMax: number;
  groveNames: { first: string[]; second: string[] };
  colors: string[];
  chatSlotMinutes: number;
  chatChancePerSlot: number;
  requestChancePerSlot: number;
  requestSizes: number[];
  requestTroops: string[];
  requestLifetimeHours: number;
  maxChat: number;
  requestCooldownMinutes: number;
  /** Chat messages one player may post per minute on the server. */
  chatPerMinute: number;
  reinforcementChunkMinutes: number;
  reinforcementChunkHousing: number;
  xpPerHousing: number;
  xpLevels: number[];
  chatLines: Record<'random' | 'greet' | 'thanks' | 'raidStart' | 'raidEnd' | 'reply' | 'donated', string[]>;
  profanity: string[];
  /** P7-07: per-language lists, applied to every line together with `profanity` (`$comment` holds the note). */
  profanityByLanguage?: Record<string, string[] | string>;
  groveRaid: {
    epoch: number;
    durationHours: number;
    attacksPerMember: number;
    /** Ledger audit E12: own attacks in a war before its chest (and Alliance XP) is paid. */
    chestMinAttacks: number;
    /** Beast Mode GT-13: share of the Keep's full camp housing an attack without a star must deploy to count. */
    chestMinDeployShare?: number;
    /** Beast Mode GT-13: share of the chest paid by the member's own stars. */
    chestStarShare?: number;
    /** Ledger audit E12: at most this many ended wars are paid when a player comes back. */
    settleWeeksMax: number;
    prepOfferHours: number;
    starOdds: { base3: number; base2: number; base1: number; perHallDiff: number };
    rewards: Record<'win' | 'draw' | 'loss', Cost & { xp: number }>;
  };
  /** Gang Wars (roadmap steps 65-66). */
  gangWar: {
    minSize: number;
    maxSize: number;
    prepHours: number;
    battleHours: number;
    attacksPerMember: number;
    /** Share of a relay strike's damage the next strike starts from. */
    relayCarry: number;
    /** Ledger audit E13: whether a war against a generated Gang pays the chest's Jade. */
    generatedOpponentJade: boolean;
    /** Attacks a member needs in the war for a chest (exploit audit 2026-11-20 #10). */
    chestMinAttacks?: number;
    /** Beast Mode GT-13: as `groveRaid.chestMinDeployShare`. */
    chestMinDeployShare?: number;
    /** Beast Mode GT-13: as `groveRaid.chestStarShare`. */
    chestStarShare?: number;
    botAfterMinutes: number;
    recentOpponents: number;
    rewards: Record<'win' | 'draw' | 'loss', Cost>;
  };
}

export interface DailyDef {
  chest: { outcomes: { id: string; label: string; weight: number; reward: Cost }[] };
  /** `jadeEveryDays`: a step's own Jade is paid at most once in this many days (report section 5 step 6, economy E05). */
  streak: { steps: { bonus: number; moonstones?: number }[]; skipsPerWeek: number; stepsLostPerMissedDay: number; historyDays: number; jadeEveryDays?: number };
  /**
   * The 28-day calendar (report section 5 step 8): fixed rewards; a `skin` day gives `repeatJade` once owned. P5-06:
   * `skins[n - 2]` is cycle n's look on that day (cycles 2 to 6), before `repeatJade`.
   */
  calendar?: { days: { reward?: Cost; skin?: string }[]; repeatJade: number; skins?: string[] };
  /** P5-06: looks given once when the lifetime count of chests opened reaches `at` (a missed day cannot touch them). */
  chestLooks?: { at: number; look: string }[];
  /** P3-07: the daily drill's reward (written at the Keep 5 economy, Keep-scaled like the chest), once per local day. */
  drill?: { reward: Cost };
}

export interface EventEffect {
  /** Extra share when collecting from collectors. */
  collectBonus?: number;
  /** Extra share of the loot from a won attack. */
  raidLootBonus?: number;
  /** Share taken off troop training costs. */
  trainingDiscount?: number;
}

/** A goal event's reward ladder: each step pays once per occurrence when `at` is reached. */
export interface GoalLadderStep {
  /** Stars (bounty) or count (counting goals) needed. */
  at: number;
  /** Bounty only: destruction % needed instead of stars (the step is reached by either). */
  destruction?: number;
  /** Soft resources are scaled by the Keep (`rewardScaleByHall`); Jade is not. */
  reward: Cost;
  /** P5-01: a look (`cosmetics.json` skin id, `earned`) this step also grants, once; owned looks are never granted twice. */
  look?: string;
}

/**
 * What a goal event asks for. `bounty`: attack the occurrence's bounty fortress (a generated base at your Keep, the
 * same for every attempt, seeded by the village). `gauntlet` (P5-02): one fortress per occurrence and Keep, seeded by
 * the occurrence key and the Keep only, so every player at a Keep attacks the identical base that week.
 */
export interface GoalDef {
  /** `festival` (review L2): a dated festival's fortress, built like a Bounty's (the village's own) but named as a festival. */
  kind: 'bounty' | 'gauntlet' | 'festival';
  /** Defense power multiplier on the fortress (1 = a same-Keep base at mid levels). */
  power: number;
  /** Gauntlet: wall HP multiplier (Trial-style modifier; absent = 1). */
  wallPower?: number;
  /** Gauntlet: tempers of these rival clans (battle.json `temper.rivals`), one picked per occurrence; absent = untempered. */
  rivals?: string[];
  ladder: GoalLadderStep[];
}

/** P5-01: a festival on a fixed calendar date each year (UTC), occurrence key `<id>#<year>`. */
export interface DatedEventDef {
  id: string;
  name: string;
  description: string;
  /** 1-12 and 1-31: the UTC day it starts (at 00:00). */
  month: number;
  day: number;
  durationHours: number;
  effect: EventEffect;
  goal?: GoalDef;
}

export interface EventsDef {
  /** Schedule start (UTC ms); the schedule repeats every `periodDays`. */
  epoch: number;
  periodDays: number;
  /** How long before a battle command arrives its own start time is believed (exploit audit 2026-11-20 #4). */
  settleSlackSeconds?: number;
  schedule: { id: string; name: string; description: string; startHour: number; durationHours: number; effect: EventEffect; goal?: GoalDef }[];
  /** P5-01: festivals on fixed dates, merged with the loop (an operator's schedule retimes the loop only). */
  dated?: DatedEventDef[];
}

export interface NotificationsDef {
  maxPerDay: number;
  /** Local hours; reminders that would land in between wait until `end`. */
  quietHours: { start: number; end: number };
  /** In priority order: when a day has too many, the earlier types win. */
  types: { id: string; label: string; default: boolean }[];
}

/**
 * Features a designer switches on for playtesting (content batch 2026-11-14). Absent in the shipped data
 * (`defaultData`), so every one is off; `withPreview` (sim/plannedContent.ts) turns them on in the sandbox.
 */
export interface FeatureFlags {
  /** Warrior Mastery (audit B4): attacks earn EXP per warrior type and mastery raises its HP and damage. */
  mastery?: boolean;
  /** Hero Hall: the player picks one unlocked hero instead of the automatic one. */
  heroChoice?: boolean;
}

export interface GameData {
  /** Absent in the shipped data: every feature off. */
  features?: FeatureFlags;
  buildings: Record<BuildingType, BuildingDef>;
  /** P5-08: `seal`, what a Keep's seal pays once (Keep-scaled) when every building that Keep allows is at its cap. */
  hall: { levels: HallLevelDef[]; seal?: { reward: Cost } };
  economy: EconomyDef;
  troops: Record<string, TroopDef>;
  battle: BattleDef;
  names: NamesDef;
  ranks: RanksDef;
  raids: RaidsDef;
  store: StoreDef;
  offers: OffersDef;
  pass: PassDef;
  cosmetics: { hallSkins: SkinDef[] };
  achievements: AchievementDef[];
  social: SocialDef;
  daily: DailyDef;
  events: EventsDef;
  notifications: NotificationsDef;
  trials: TrialsDef;
}

/** A Shadow Trial modifier (affix) that applies on every `every`-th tier. */
export interface TrialModifierDef {
  id: string;
  every: number;
  /** P1-07: the modifier lands on tiers t with (t − offset) mod every = 0 (absent: 0). */
  offset?: number;
  name: string;
  description: string;
  power?: number;
  wallPower?: number;
  /** Beast Mode GT-09: added to the tier's level bias (clamped 0..1), so a hard modifier is not also a maxed fortress. */
  levelBiasShift?: number;
  /** P1-07: the fortress is tempered as this rival clan tempers its outposts (`battle.json` `temper.rivals`), from the temper unlock Keep. */
  rival?: string;
  /** P1-07: only on fortresses of these layouts (an alternate fortress of another layout does not carry it). */
  layouts?: string[];
}

export interface TrialsDef {
  tiersPerHall: number;
  /**
   * Beast Mode GT-09: the level bias a Keep's tiers span, first to last (default [0, 1]). [0, 1] made each Keep's
   * last tier a maxed fortress and the next Keep's first a fresh one: a sawtooth.
   */
  levelBiasRange?: [number, number];
  /** P5-06: looks given once when the best cleared tier first reaches `tier`. */
  looks?: { tier: number; look: string }[];
  /** P3-06: a village may attempt the first tier of the Keep this many below its own (`trialCatchUpTier`). */
  catchUpKeepsBelow?: number;
  powerGrowthPerTier: number;
  maxPower: number;
  starsToClear: number;
  rewardShareOfRaidLoot: number;
  rewardLog2Growth: number;
  /** P1-06: past the Keep ladder each tier's reward grows by this share per tier (linear, so it keeps growing a little). */
  rewardGrowthPerTierBeyond?: number;
  jadeEveryTiers: number;
  jadeReward: number;
  modifiers: TrialModifierDef[];
  /** Fortresses generated per tier; the one of median strength is used. */
  candidates: number;
  /** Authored power factor per layout id, so every layout is about as hard at the same tier. */
  layoutPower: Record<string, number>;
  /** Alternate fortresses a player may switch the next tier to (one per failed attempt). */
  maxAlternates: number;
  /**
   * Economy E27: a "clear N Trial tiers" task is offered only while the next N tiers are at or below the player's
   * Keep and their growth past the last Keep (`powerGrowthPerTier` compounded) is at most this. Absent: no limit.
   */
  taskMaxGrowth?: number;
}

/** An attack that has started (troops deployed) but not been banked yet. */
export interface PendingBattle {
  /** 'bounty' (a goal event's fortress, `eventKey`) and 'rematch' (`defenseId`) settle with `bountyEnd` / `rematchEnd`. */
  kind: 'raid' | 'trial' | 'war' | 'bounty' | 'rematch';
  eventKey?: string;
  defenseId?: string;
  tier?: number;
  /** Alliance War: the enemy base attacked. */
  target?: number;
  /** The battle rules it was fought under (SIM_RULES). */
  rules?: number;
  opponentName: string;
  setup: import('./battle/types').BattleSetup;
  deployments: import('./battle/types').Deployment[];
  /** Server ticket for an online raid, so the report can still be sent. */
  ticket?: string;
  /** A Gang War strike (kind 'war'): its report goes to the Gang War, not the Alliance War (step 67). */
  channel?: 'gangwar';
  /** A raid's declared stake (save v21, sim/carry.ts). */
  stake?: number;
  at: number;
}
