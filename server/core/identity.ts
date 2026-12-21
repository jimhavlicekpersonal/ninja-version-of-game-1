import { censorText, hasContact } from '../../src/gameplay/sim/social/grove';
import { NAME_ERROR_TEXT, checkName } from '../../src/gameplay/sim/social/names';
import { PROTOCOL_VERSION, type BalanceResponse, type HelloResponse, type PlayerView, type RegisterResponse } from '../../src/backend/net/protocol';
import type { Player } from '../repo';
import { requireRules } from './rules';
import { HOUR, MIN, type ServerContext } from './context';
import { purchaseFeatures } from './purchases';
import { changeName, nameChangeAt, nameForNewPlayer } from './names';
import { NameTakenError } from '../repo';
import { serverHasContact } from './contactFilter';
import { confirmRotation } from './links';
import { complianceFeatures } from './compliance';
import { fail, detailError, utcDate, appeal } from './errors';

/**
 * The oldest game this server serves (protocol 7: villages kept on the server,
 * client headers, idempotent writes). Protocol 8 games are served too: they add
 * the data version and read `supportedRules` / `minClientBuild` from hello.
 */
export const MIN_PROTOCOL = 7;

// `alliance-remove`: exploit audit 2026-12-20 (EXP-05), the leader's POST /v1/grove/members/:id/remove.
export const FEATURES = ['pvp', 'leaderboard', 'groves', 'grove-chat', 'donations', 'grove-raid', 'alliance-remove'];

export function hello(ctx: ServerContext): HelloResponse {
  return { name: 'toadstool-kingdoms', protocol: PROTOCOL_VERSION, minProtocol: MIN_PROTOCOL, serverTime: ctx.now(), ...(ctx.policy.productsOff.length ? { pausedProducts: [...ctx.policy.productsOff] } : {}), features: [...FEATURES, 'warriors-50', 'defense-counters', 'server-seed', 'account-deletion', 'reports', 'blocks', 'server-economy', 'village-import', 'links', 'power-ranking', 'rules-versions', 'friends', 'unique-names', 'platform-friends', 'duels', 'gangs', 'gang-wars', 'age-bands', 'deletion-codes', 'notices', 'sessions', 'attack-commit', 'seed-at-start', 'stats', 'rules-acceptance', 'tempering', 'stakes', 'signin-nonce', 'session-control', 'complaints', 'referrals', 'shared-replays', 'event-schedule', 'chest-entropy', 'gzip-requests', ...complianceFeatures(ctx), ...(ctx.balance ? ['balance-bundles'] : []), ...purchaseFeatures(ctx), ...(ctx.push.enabled ? ['push', ...(ctx.push.platforms ?? []).map((x) => `push-${x}`)] : [])].filter((f) => !ctx.policy.featuresOff.includes(f)), supportedRules: ctx.rules.supportedRules(), dataVersion: ctx.rules.live.dataVersion, ...(ctx.rules.minClientBuild ? { minClientBuild: ctx.rules.minClientBuild } : {}), ...(ctx.eventSchedule ? { events: ctx.eventSchedule } : {}), ...(ctx.policy.significantUpdateBuild ? { significantUpdateBuild: ctx.policy.significantUpdateBuild } : {}) };
}

/** GET /v1/balance (step 76): the signed number changes in force, for games with the same battle rules. */
export function balance(ctx: ServerContext): BalanceResponse {
  return { bundle: ctx.balance, ...(ctx.balanceCohorts?.length ? { cohorts: ctx.balanceCohorts } : {}) };
}

/** A name the player chose: refused with a reason when it can't be used (src/gameplay/sim/social/names.ts). */
export function chosenName(raw: unknown, ctx: ServerContext): string {
  const c = checkName(raw);
  if (c.error) throw detailError(400, 'bad_request', NAME_ERROR_TEXT[c.error]);
  // Backend batch 2026-11-13 (C25): the server's stronger check on top of the shared filter.
  if (hasContact(c.name) || serverHasContact(c.name)) throw fail(400, 'bad_request', 'name.contact');
  return censorText(c.name, ctx.data);
}

export async function register(ctx: ServerContext, name: unknown): Promise<RegisterResponse> {
  const token = ctx.newToken();
  const t = ctx.now();
  // The id first, before anything waits (ids stay in call order).
  const id = ctx.uuid();
  // Names are unique (step 59): a taken or refused name becomes the closest free one (the player can change it).
  const named = await nameForNewPlayer(ctx, name);
  const player: Player = {
    id,
    name: named.name,
    nameKey: named.nameKey,
    tokenHash: await ctx.hash(token),
    trophies: ctx.data.ranks.startingTrophies,
    hallLevel: 1,
    shieldUntil: t + ctx.data.raids.newPlayerShieldHours * HOUR,
    base: null,
    groveId: null,
    createdAt: t,
    updatedAt: t,
    lastSeenAt: t,
    mutedUntil: 0,
  };
  try {
    await ctx.repo.createPlayer(player);
  } catch (e) {
    if (!(e instanceof NameTakenError)) throw e;
    // Someone took it a moment ago: the next free one.
    const again = await nameForNewPlayer(ctx, `${named.name} `);
    await ctx.repo.createPlayer({ ...player, name: again.name, nameKey: again.nameKey });
  }
  return { playerId: player.id, token };
}

/** Beast Mode SEC-04: requests further apart than this start a new online session (`Player.onlineSince`). */
export const ONLINE_GAP_MS = 5 * MIN;

/** Find the player behind a bearer token, and note that they were seen. */
export async function authenticate(ctx: ServerContext, token: string | undefined): Promise<Player> {
  const hash = token ? await ctx.hash(token) : '';
  // Backend A16: a rotated token's first use confirms the rotation (links.ts).
  const p = hash ? ((await ctx.repo.playerByTokenHash(hash)) ?? (await confirmRotation(ctx, hash))) : null;
  if (!p) throw fail(401, 'unauthorized', 'auth.unknown_token');
  // Which device token this is (re-audit: unlink and "sign out other devices" keep this one).
  p.session = hash;
  const t = ctx.now();
  if (p.bannedUntil) {
    if (p.bannedUntil > t) throw fail(403, 'banned', p.banReason ? 'auth.banned_reason' : 'auth.banned', { until: utcDate(p.bannedUntil), ...(p.banReason ? { reason: p.banReason } : {}) }, { more: [appeal(ctx)] });
    // The suspension is over: back on the ladders.
    await ctx.repo.updatePlayer(p.id, { bannedUntil: 0, banReason: null });
    if (p.base) await ctx.board.set(p.id, p.trophies, p.createdAt);
    p.bannedUntil = 0;
  }
  if (t - p.lastSeenAt > MIN) {
    // Beast Mode SEC-04: a gap longer than ONLINE_GAP_MS starts a new online session.
    const onlineSince = t - p.lastSeenAt > ONLINE_GAP_MS || !p.onlineSince ? t : p.onlineSince;
    await ctx.repo.updatePlayer(p.id, { lastSeenAt: t, onlineSince });
    p.onlineSince = onlineSince;
    // Device tokens unused for a long time are pruned (links.ts): note this one's use.
    if (hash !== p.tokenHash) await ctx.repo.touchToken(hash, t);
    p.lastSeenAt = t;
  }
  return p;
}

export function playerView(p: Player, now = Date.now()): PlayerView {
  return { id: p.id, name: p.name, trophies: p.trophies, hallLevel: p.hallLevel, shieldUntil: p.shieldUntil, groveId: p.groveId, nameChangeAt: nameChangeAt(p, now), ...(p.staff ? { staff: true } : {}) };
}

/** PUT /v1/me: change name (unique, one change per 28 days; refusals offer free names). */
export async function rename(ctx: ServerContext, me: Player, name: unknown): Promise<PlayerView> {
  requireRules(ctx, me);
  return playerView(await changeName(ctx, me, name), ctx.now());
}
