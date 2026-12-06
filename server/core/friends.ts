import { isolateName } from '../../src/gameplay/sim/social/names';
/**
 * Friends (roadmap step 59; design in docs/backend/PVP_ROADMAP.md 5.2).
 *
 * - Find a player by typing their exact name (case and space/_/- don't
 *   matter; no partial matches, no browsing, rate limited), by friend code,
 *   or from a share link / QR code that carries the code.
 * - "Who can find me by name": everyone, friends of friends, or nobody (friend
 *   code only). Friends can always find each other. A miss and a hidden
 *   player look the same: "No player with that name".
 * - Requests: one per pair, lapse after 14 days; asking someone who already
 *   asked you makes you friends. At most 100 friends.
 * - Blocking (moderation.ts) ends a friendship and its requests, and hides
 *   each player from the other's lookups and requests.
 */
import { FINDABLE, FRIEND_CODE_ALPHABET, NAME_CHANGE_DAYS, nameKey, nameShapeProblem, normalizeFriendCode, tidyName } from '../../src/backend/net/names';
import { leagueFor } from '../../src/gameplay/sim/ranks';
import type { FriendRequestBody, FriendRequestResult, FriendRequestView, FriendsResponse, FriendView, PlatformFriendsRequest, PlatformFriendsResponse, PlayerCard, PrivacyRequest } from '../../src/backend/net/protocol';
import { NameTakenError, type FriendRequest, type Player } from '../repo';
import { HOUR, type ServerContext } from './context';
import { ageBandOf } from './age';
import { fail } from './errors';
import { limiterOf } from './village';

const DAY = 24 * HOUR;
/** Most friends a player can have. */
export const MAX_FRIENDS = 100;
/** Requests lapse after this many days. */
export const FRIEND_REQUEST_DAYS = 14;
/** Most open requests a player can have sent at once. */
export const MAX_OUTGOING = 50;

type Relation = PlayerCard['relation'];

interface Social {
  friends: Map<string, number>;
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  blocked: Set<string>;
}

async function socialOf(ctx: ServerContext, me: Player): Promise<Social> {
  const since = ctx.now() - FRIEND_REQUEST_DAYS * DAY;
  const [friends, requests, blocks] = await Promise.all([ctx.repo.friendsOf(me.id), ctx.repo.friendRequestsOf(me.id, since), ctx.repo.blocksOf(me.id)]);
  return {
    friends: new Map(friends.map((f) => [f.id, f.since])),
    incoming: requests.filter((r) => r.toId === me.id),
    outgoing: requests.filter((r) => r.fromId === me.id),
    blocked: new Set(blocks.map((b) => b.blockedId)),
  };
}

/** Did either player block the other? */
async function blockedEitherWay(ctx: ServerContext, a: Player, b: Player, mine?: Social): Promise<boolean> {
  const myBlocks = mine?.blocked ?? new Set((await ctx.repo.blocksOf(a.id)).map((x) => x.blockedId));
  if (myBlocks.has(b.id)) return true;
  return (await ctx.repo.blocksOf(b.id)).some((x) => x.blockedId === a.id);
}

function relationTo(me: Player, s: Social, otherId: string): Relation {
  if (otherId === me.id) return 'self';
  if (s.friends.has(otherId)) return 'friend';
  if (s.outgoing.some((r) => r.toId === otherId)) return 'requested';
  if (s.incoming.some((r) => r.fromId === otherId)) return 'incoming';
  return 'none';
}

async function allianceName(ctx: ServerContext, p: Player): Promise<string | null> {
  return p.groveId ? ((await ctx.repo.getGrove(p.groveId))?.name ?? null) : null;
}

async function card(ctx: ServerContext, p: Player, relation: Relation): Promise<PlayerCard> {
  const t = ctx.now();
  const formerly = p.previousName && p.nameChangedAt && t - p.nameChangedAt < NAME_CHANGE_DAYS * DAY ? p.previousName : undefined;
  return {
    id: p.id,
    name: p.name,
    keep: p.hallLevel,
    honor: p.trophies,
    league: leagueFor(p.trophies, ctx.data).id,
    alliance: await allianceName(ctx, p),
    ...(p.staff ? { staff: true } : {}),
    ...(formerly ? { formerly } : {}),
    relation,
  };
}

async function friendView(ctx: ServerContext, p: Player, since: number): Promise<FriendView> {
  return { ...(await card(ctx, p, 'friend')), since, ...(p.showOnline !== false ? { lastSeen: p.lastSeenAt } : {}) };
}

async function requestView(ctx: ServerContext, r: FriendRequest, other: Player, relation: Relation): Promise<FriendRequestView> {
  return { id: r.id, at: r.at, expiresAt: r.at + FRIEND_REQUEST_DAYS * DAY, player: await card(ctx, other, relation) };
}

function newCode(ctx: ServerContext): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += FRIEND_CODE_ALPHABET[Math.floor(ctx.random() * FRIEND_CODE_ALPHABET.length)];
  return `KAGE-${s}`;
}

/** This player's friend code, made the first time it is needed. */
export async function friendCodeOf(ctx: ServerContext, me: Player): Promise<string> {
  if (me.friendCode) return me.friendCode;
  for (let i = 0; i < 20; i++) {
    const code = newCode(ctx);
    if (await ctx.repo.playerByFriendCode(code)) continue;
    try {
      await ctx.repo.updatePlayer(me.id, { friendCode: code });
      me.friendCode = code;
      return code;
    } catch (e) {
      if (!(e instanceof NameTakenError)) throw e;
    }
  }
  throw fail(503, 'conflict', 'friend.code_failed');
}

/** GET /v1/friends */
export async function friends(ctx: ServerContext, me: Player): Promise<FriendsResponse> {
  const s = await socialOf(ctx, me);
  const code = await friendCodeOf(ctx, me);
  const views: FriendView[] = [];
  for (const [id, since] of s.friends) {
    const p = await ctx.repo.getPlayer(id);
    if (p) views.push(await friendView(ctx, p, since));
  }
  views.sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0) || a.name.localeCompare(b.name));
  const reqs = async (list: FriendRequest[], other: (r: FriendRequest) => string, relation: Relation) => {
    const out: FriendRequestView[] = [];
    for (const r of list) {
      const p = await ctx.repo.getPlayer(other(r));
      if (p && !s.blocked.has(p.id)) out.push(await requestView(ctx, r, p, relation));
    }
    return out.sort((a, b) => b.at - a.at);
  };
  return {
    code,
    findable: me.findable ?? 'everyone',
    showOnline: me.showOnline !== false,
    friends: views,
    incoming: await reqs(s.incoming, (r) => r.fromId, 'incoming'),
    outgoing: await reqs(s.outgoing, (r) => r.toId, 'requested'),
    max: MAX_FRIENDS,
  };
}

/** May `me` find `p` by typing their name? */
async function findableBy(ctx: ServerContext, me: Player, p: Player, s: Social): Promise<boolean> {
  if (p.id === me.id || s.friends.has(p.id)) return true;
  if (p.bannedUntil && p.bannedUntil > ctx.now()) return false;
  if (await blockedEitherWay(ctx, me, p, s)) return false;
  // Under 13 (re-audit): never found by name, whatever the setting says.
  if ((await ageBandOf(ctx.repo, p.id)) === 'under13') return false;
  const who = p.findable ?? 'everyone';
  if (who === 'everyone') return true;
  if (who === 'nobody') return false;
  // Friends of friends: someone is friends with both.
  const theirs = await ctx.repo.friendsOf(p.id);
  return theirs.some((f) => s.friends.has(f.id));
}

/** A tie through play that lets a friend request by id through: they asked first, the same Alliance or Gang, or (backend A14) a duel between them. */
async function relatedByPlay(ctx: ServerContext, me: Player, p: Player, s: Social): Promise<boolean> {
  if (s.incoming.some((r) => r.fromId === p.id)) return true;
  if (p.bannedUntil && p.bannedUntil > ctx.now()) return false;
  if (await blockedEitherWay(ctx, me, p, s)) return false;
  if ((await ageBandOf(ctx.repo, p.id)) === 'under13') return false;
  if (me.groveId && me.groveId === p.groveId) return true;
  const [mine, theirs] = await Promise.all([ctx.repo.squadOf(me.id), ctx.repo.squadOf(p.id)]);
  if (mine && theirs && mine.squadId === theirs.squadId) return true;
  // Backend A14: duel partners (friends who dueled and later fell out of touch: an unfriend, a lost
  // account) may ask again; the duel tallies keep who fought whom.
  return (await ctx.repo.duelTallies(me.id)).some((d) => (d.attackerId === me.id && d.defenderId === p.id) || (d.attackerId === p.id && d.defenderId === me.id));
}

/** GET /v1/players/lookup?name= : exactly one player, or "No player with that name" (also when they hide). */
export async function lookup(ctx: ServerContext, me: Player, rawName: unknown): Promise<PlayerCard> {
  const name = tidyName(rawName);
  if (nameShapeProblem(name)) throw fail(404, 'not_found', 'friend.no_name');
  const p = await ctx.repo.playerByNameKey(nameKey(name));
  const s = await socialOf(ctx, me);
  if (!p || !(await findableBy(ctx, me, p, s))) {
    ctx.metrics.count('tk_friend_lookups_total', { found: 'no' });
    throw fail(404, 'not_found', 'friend.no_name');
  }
  ctx.metrics.count('tk_friend_lookups_total', { found: 'yes' });
  return card(ctx, p, relationTo(me, s, p.id));
}

/** GET /v1/players/code/:code : a friend code was shared on purpose, so privacy does not hide it (blocks do). */
export async function byCode(ctx: ServerContext, me: Player, rawCode: unknown): Promise<PlayerCard> {
  const code = normalizeFriendCode(rawCode);
  const p = code ? await ctx.repo.playerByFriendCode(code) : null;
  const s = await socialOf(ctx, me);
  if (!p || (p.id !== me.id && (await blockedEitherWay(ctx, me, p, s)))) throw fail(404, 'not_found', 'friend.no_code');
  return card(ctx, p, relationTo(me, s, p.id));
}

async function becomeFriends(ctx: ServerContext, a: Player, b: Player): Promise<number> {
  const t = ctx.now();
  await ctx.repo.transaction(async (tx) => {
    // Beast Mode SEC-13 (L1): counted under both players' locks (in id order), so parallel accepts cannot pass the cap.
    for (const id of [a.id, b.id].sort()) await tx.lockPlayer(id);
    const [fa, fb] = await Promise.all([tx.friendsOf(a.id), tx.friendsOf(b.id)]);
    if (fa.length >= MAX_FRIENDS) throw fail(409, 'full', 'friend.you_full', { max: MAX_FRIENDS });
    if (fb.length >= MAX_FRIENDS) throw fail(409, 'full', 'friend.they_full', { name: isolateName(b.name) });
    await tx.addFriendship(a.id, b.id, t);
    await tx.deleteFriendRequestsBetween(a.id, b.id);
  });
  return t;
}

/** POST /v1/friends/requests */
export async function request(ctx: ServerContext, me: Player, body: FriendRequestBody | undefined): Promise<FriendRequestResult> {
  const s = await socialOf(ctx, me);
  let p: Player | null = null;
  if (body?.code) {
    const code = normalizeFriendCode(body.code);
    p = code ? await ctx.repo.playerByFriendCode(code) : null;
  } else if (body?.name) {
    const name = tidyName(body.name);
    const found = nameShapeProblem(name) ? null : await ctx.repo.playerByNameKey(nameKey(name));
    p = found && (await findableBy(ctx, me, found, s)) ? found : null;
  } else if (body?.playerId) {
    // From a card the player already saw (a lookup, an Alliance list, a replay). Report section 5 step 7
    // (backend A14): player ids show in chat, replays, duels and Gang views, so the id alone used to reach
    // anyone, including an under-13 or a "nobody" player. Now the same rules as a name lookup apply, or a
    // real tie: they asked first, or they share the Alliance or Gang (never with a suspended or under-13 player).
    const found = await ctx.repo.getPlayer(String(body.playerId));
    p = found && ((await findableBy(ctx, me, found, s)) || (await relatedByPlay(ctx, me, found, s))) ? found : null;
  }
  if (!p) throw fail(404, 'not_found', body?.code ? 'friend.no_code' : 'friend.no_name');
  if (p.id === me.id) throw fail(400, 'bad_request', 'friend.self');
  if (await blockedEitherWay(ctx, me, p, s)) throw fail(404, 'not_found', 'friend.no_name');
  if (s.friends.has(p.id)) return { status: 'friends', friend: await friendView(ctx, p, s.friends.get(p.id)!) };
  // They asked first: asking back makes you friends.
  if (s.incoming.some((r) => r.fromId === p!.id)) {
    const since = await becomeFriends(ctx, me, p);
    return { status: 'friends', friend: await friendView(ctx, p, since) };
  }
  const open = s.outgoing.find((r) => r.toId === p!.id);
  if (open) return { status: 'sent', request: await requestView(ctx, open, p, 'requested') };
  if (s.outgoing.length >= MAX_OUTGOING) throw fail(409, 'full', 'friend.requests_waiting');
  if (s.friends.size >= MAX_FRIENDS) throw fail(409, 'full', 'friend.you_full', { max: MAX_FRIENDS });
  const r: FriendRequest = { id: ctx.uuid(), fromId: me.id, toId: p.id, at: ctx.now() };
  await ctx.repo.addFriendRequest(r);
  // Blueprint audit 2026-11-27 (API-10): one push per sender and recipient for a request's lifetime, so cancelling
  // and sending again cannot use up the recipient's daily pushes (the request itself is still made).
  if ((await limiterOf(ctx).hit('friendRequestPush', `${me.id}>${p.id}`, ctx.now())).ok) ctx.push.notify(p.id, { type: 'friends', title: `${isolateName(me.name)} wants to be friends`, body: 'Open Friends to answer.' });
  ctx.metrics.count('tk_friend_requests_total', { via: body?.code ? 'code' : body?.name ? 'name' : 'card' });
  return { status: 'sent', request: await requestView(ctx, r, p, 'requested') };
}

/** POST /v1/friends/requests/:id { accept } : answer a request to me. */
export async function answer(ctx: ServerContext, me: Player, id: unknown, accept: unknown): Promise<FriendRequestResult | undefined> {
  const r = await ctx.repo.getFriendRequest(String(id ?? ''));
  if (!r || r.toId !== me.id || r.at <= ctx.now() - FRIEND_REQUEST_DAYS * DAY) throw fail(404, 'not_found', 'friend.request_gone');
  const from = await ctx.repo.getPlayer(r.fromId);
  if (!from) {
    await ctx.repo.deleteFriendRequest(r.id);
    throw fail(404, 'not_found', 'friend.request_gone');
  }
  if (accept !== true) {
    await ctx.repo.deleteFriendRequest(r.id);
    return undefined;
  }
  const since = await becomeFriends(ctx, me, from);
  ctx.push.notify(from.id, { type: 'friends', title: `${isolateName(me.name)} accepted your friend request`, body: 'Duel them, or invite them to your Gang.' });
  return { status: 'friends', friend: await friendView(ctx, from, since) };
}

/** DELETE /v1/friends/requests/:id : take back my own request. */
export async function cancel(ctx: ServerContext, me: Player, id: unknown): Promise<void> {
  const r = await ctx.repo.getFriendRequest(String(id ?? ''));
  if (r && r.fromId === me.id) await ctx.repo.deleteFriendRequest(r.id);
}

/** DELETE /v1/friends/:id */
export async function unfriend(ctx: ServerContext, me: Player, playerId: unknown): Promise<void> {
  await ctx.repo.removeFriendship(me.id, String(playerId ?? ''));
}

/** Most platform friend ids one call may check. */
export const MAX_PLATFORM_IDS = 300;

/**
 * POST /v1/friends/platform (step 61): which of the caller's Game Center or
 * Play Games friends play Kagemura. Only for a caller who linked that platform
 * (so the ids are their own friends list, not a guess list), capped, rate
 * limited, and players who hide from search (`nobody`) or blocked either way
 * are left out.
 */
export async function platformFriends(ctx: ServerContext, me: Player, req: Partial<PlatformFriendsRequest> | undefined): Promise<PlatformFriendsResponse> {
  const provider = req?.provider;
  if (provider !== 'gamecenter' && provider !== 'playgames') throw fail(400, 'bad_request', 'friend.bad_provider');
  const linked = (await ctx.repo.linksOf(me.id)).some((l) => l.provider === provider);
  if (!linked) throw fail(403, 'unauthorized', 'friend.link_first', { provider: provider === 'gamecenter' ? 'Game Center' : 'Play Games' });
  const ids = [...new Set((Array.isArray(req?.ids) ? req.ids : []).filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 200))].slice(0, MAX_PLATFORM_IDS);
  const s = await socialOf(ctx, me);
  const players: PlayerCard[] = [];
  for (const id of ids) {
    const playerId = await ctx.repo.playerByIdentity(provider, id);
    if (!playerId || playerId === me.id) continue;
    const p = await ctx.repo.getPlayer(playerId);
    if (!p || (p.findable ?? 'everyone') === 'nobody' || (p.bannedUntil && p.bannedUntil > ctx.now())) continue;
    if ((await ageBandOf(ctx.repo, p.id)) === 'under13') continue;
    if (await blockedEitherWay(ctx, me, p, s)) continue;
    players.push(await card(ctx, p, relationTo(me, s, p.id)));
  }
  ctx.metrics.count('tk_friend_imports_total', { provider });
  return { players };
}

/** PUT /v1/me/privacy */
export async function setPrivacy(ctx: ServerContext, me: Player, req: PrivacyRequest | undefined): Promise<FriendsResponse> {
  const patch: { findable?: Player['findable']; showOnline?: boolean } = {};
  if (req?.findable !== undefined) {
    if (!FINDABLE.includes(req.findable)) throw fail(400, 'bad_request', 'friend.bad_findable');
    if (req.findable !== 'nobody' && (await ageBandOf(ctx.repo, me.id)) === 'under13') throw fail(403, 'age_restricted', 'friend.under13_findable');
    patch.findable = req.findable;
  }
  if (req?.showOnline !== undefined) patch.showOnline = req.showOnline === true;
  if (Object.keys(patch).length) await ctx.repo.updatePlayer(me.id, patch);
  return friends(ctx, { ...me, ...patch });
}
