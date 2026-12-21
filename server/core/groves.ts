import { ALLIANCE_REMOVE_BAN_DAYS, presetChatId } from '../../src/backend/net/protocol';
/** Real Groves: membership, filtered chat, troop requests and donations. */
import { filterText } from '../../src/gameplay/sim/social/grove';
import { CONTACT_REMOVED, enforceChat } from './contactFilter';
import { isolateName } from '../../src/gameplay/sim/social/names';
import { troopLevelCapAt, troopLevelOf } from '../../src/gameplay/sim/research';
import { reinforcementCapacity, reinforcementHousing } from '../../src/gameplay/sim/social/grove';
import { deserialize } from '../../src/gameplay/sim/save';
import type { ChatResponse, ChatView, DonateRequest, DonateResponse, GroveSummary, GroveView, GrovesResponse, InboxResponse, MemberView, RequestView, RequestsResponse } from '../../src/backend/net/protocol';
import type { ChatRow, Grove, Player, TroopRequest } from '../repo';
import { requireRules } from './rules';
import { HOUR, MIN, type ServerContext } from './context';
import { chosenName } from './identity';
import { blockedIds, checkNotMuted } from './moderation';
import { checkChatAllowed, ageBandOf } from './age';
import { withholdForReader } from './compliance';
import { maxReinforcementAt } from './pvp';
import { applyServerResult, hasServerVillage, requireHeldVillage } from './village';
import { detailError, fail, requireFeature, utcDate } from './errors';
import { isReservedName, nameSkeleton } from '../../src/backend/net/names';


/** Longest chat message accepted (the game's input allows 160 characters). */
export const CHAT_MAX_CHARS = 200;

/**
 * Blueprint audit 2026-11-27 (API-1): after leaving an Alliance, a player waits this long before joining or
 * founding one (Gangs wait 24 hours), so one account cannot churn join and leave lines into any chat.
 */
export const ALLIANCE_REJOIN_MINUTES = 30;
/** A member who leaves within this many minutes of joining leaves no "left" line (API-1: no churn lines). */
export const ALLIANCE_QUIET_LEAVE_MINUTES = 10;
/** Browsing (no search) offers only Alliances with a member seen in this many days (API-4). */
export const BROWSE_ACTIVE_DAYS = 14;
/** Most chat rows one answer carries; a cursor pages forward through the rest (API-1: none are dropped). */
export const CHAT_PAGE = 100;
/**
 * Exploit audit 2026-12-20 (EXP-05 / SOC-3): a member the leader removed may not join that Alliance again for
 * `ALLIANCE_REMOVE_BAN_DAYS` (protocol.ts, 7; any other Alliance at once). Long enough that a squatter cannot simply
 * rejoin, short enough that a removal in a quarrel is not for ever (docs/DECISIONS.md, "Exploit audit 2026-12-20
 * fixes: social lane").
 */
const DAY = 24 * HOUR;

/** EXP-19 / SOC-8: a warrior id the data really has (`constructor`, `__proto__`, `toString` are not warriors). */
function troopDef(ctx: ServerContext, troop: unknown) {
  return typeof troop === 'string' && Object.hasOwn(ctx.data.troops, troop) ? ctx.data.troops[troop] : undefined;
}

/**
 * EXP-10 / SOC-4: an under-13 player founds an Alliance or Gang only under a name the game makes (a typed name could
 * carry personal details, as a typed player name could). Free of `taken` (tried a few times; the caller re-checks).
 */
export async function generatedGroupName(ctx: ServerContext, taken: (name: string) => Promise<boolean>): Promise<string> {
  const n = ctx.data.social.groveNames;
  let name = '';
  for (let i = 0; i < 12; i++) {
    name = `${n.first[Math.floor(ctx.random() * n.first.length)]} ${n.second[Math.floor(ctx.random() * n.second.length)]}`;
    if (i >= 8) name = `${name} ${Math.floor(ctx.random() * 90) + 10}`;
    if (!isReservedName(name) && !(await taken(name))) return name;
  }
  return name;
}

/** A typed group name from an under-13 player is refused (an empty one means "make one for me"). */
export async function under13GroupName(ctx: ServerContext, me: Player, name: unknown): Promise<boolean> {
  if ((await ageBandOf(ctx.repo, me.id)) !== 'under13') return false;
  if (String(name ?? '').trim()) throw fail(403, 'age_restricted', 'name.under13'); // the text a typed player name gets
  return true;
}

/** Refuse a join or a new Alliance while the player's rejoin wait runs (API-1). */
function checkRejoinWait(ctx: ServerContext, me: Player): void {
  const at = (me.groveLeftAt ?? 0) + ALLIANCE_REJOIN_MINUTES * MIN;
  // An existing, translated text ("Slow down a little. Try again in N seconds."): no new string for every language.
  if (at > ctx.now()) throw fail(429, 'cooldown', 'rate.other', { seconds: Math.ceil((at - ctx.now()) / 1000) });
}

export function maxMembers(ctx: ServerContext): number {
  return ctx.data.social.membersMax;
}

/** Largest Grove Lodge a player at this hall level can have. */
export function maxReinforcement(hall: number, ctx: ServerContext): number {
  return maxReinforcementAt(hall, ctx.data);
}

async function requireGrove(ctx: ServerContext, me: Player): Promise<{ grove: Grove; role: MemberView['role']; xp: number; joinedAt: number }> {
  const m = await ctx.repo.getMembership(me.id);
  const grove = m ? await ctx.repo.getGrove(m.groveId) : null;
  if (!m || !grove) throw fail(404, 'not_in_grove', 'alliance.not_member');
  return { grove, role: m.role, xp: m.xp, joinedAt: m.joinedAt };
}

export { requireGrove };

function chatView(c: ChatRow): ChatView {
  return { id: c.id, at: c.at, from: c.playerId ? { id: c.playerId, name: c.name ?? 'Friend' } : null, text: c.text, kind: c.kind, ...(c.presetId === undefined ? {} : {presetId: c.presetId}) };
}

async function system(ctx: ServerContext, groveId: string, text: string): Promise<void> {
  await ctx.repo.addChat({ id: ctx.uuid(), groveId, at: ctx.now(), playerId: null, name: null, text, kind: 'system' });
}

export async function groveView(ctx: ServerContext, me: Player, grove: Grove): Promise<GroveView> {
  const rows = await ctx.repo.members(grove.id);
  const members: MemberView[] = [];
  for (const r of rows) {
    const p = await ctx.repo.getPlayer(r.playerId);
    if (!p) continue;
    // Security audit 2026-11-20 (S4): as in Gangs and friends, last seen only for a member who shows being online
    // (players under 18 never do), since anyone can join an open Alliance.
    members.push({ id: p.id, name: p.name, role: r.role, trophies: p.trophies, hallLevel: p.hallLevel, ...(p.showOnline !== false ? { lastSeenAt: p.lastSeenAt } : {}), xp: r.xp });
  }
  members.sort((a, b) => b.trophies - a.trophies);
  const mine = rows.find((r) => r.playerId === me.id);
  return { id: grove.id, name: grove.name, color: grove.color, maxMembers: maxMembers(ctx), members, you: { id: me.id, role: mine?.role ?? 'Member', xp: mine?.xp ?? 0 } };
}

export async function listGroves(ctx: ServerContext, me: Player, query: string): Promise<GrovesResponse> {
  const q = String(query ?? '');
  const max = maxMembers(ctx);
  // API-4: the store filters (room left; for browsing, a member seen lately) and orders before its limit.
  const rows = await ctx.repo.listGroves(q, 30, { belowMembers: max, trophies: me.trophies, ...(q.trim() ? {} : { activeSince: ctx.now() - BROWSE_ACTIVE_DAYS * 24 * HOUR }) });
  const groves: GroveSummary[] = rows
    .filter((g) => g.members < max)
    .sort((a, b) => Math.abs(a.averageTrophies - me.trophies) - Math.abs(b.averageTrophies - me.trophies) || b.lastActiveAt - a.lastActiveAt)
    .slice(0, 30)
    .map((g) => ({ id: g.id, name: g.name, color: g.color, members: g.members, maxMembers: max, averageTrophies: g.averageTrophies }));
  return { groves };
}

export async function createGrove(ctx: ServerContext, me: Player, name: unknown): Promise<GroveView> {
  requireRules(ctx, me);
  if (await ctx.repo.getMembership(me.id)) throw fail(409, 'already_in_grove', 'alliance.leave_first');
  checkRejoinWait(ctx, me);
  // EXP-10: under 13, no typed name; the game makes one.
  const clean = (await under13GroupName(ctx, me, name)) ? await generatedGroupName(ctx, (n) => ctx.repo.groveNameTaken(nameSkeleton(n), n)) : chosenName(name, ctx);
  // Blueprint audit 2026-11-27 (API-7): the reserved words (and their digit look-alikes) player and Gang names get.
  if (isReservedName(clean)) throw detailError(400, 'bad_request', 'That name is reserved.');
  const colors = ctx.data.social.colors;
  const nameKey = nameSkeleton(clean);
  const grove: Grove = { id: ctx.uuid(), name: clean, color: colors[Math.floor(ctx.random() * colors.length)], createdAt: ctx.now(), nameKey };
  await ctx.repo.transaction(async (tx) => {
    // EXP-20 / SOC-9: one Alliance (with members) per name skeleton, checked under the name's lock so two founders
    // of one name cannot both pass.
    await tx.lockPlayer(`grove-name:${nameKey}`);
    if (await tx.groveNameTaken(nameKey, clean)) throw fail(409, 'conflict', 'alliance.name_taken');
    await tx.createGrove(grove);
    if (!(await tx.addMember({ groveId: grove.id, playerId: me.id, role: 'Leader', joinedAt: ctx.now(), xp: 0 }))) throw fail(409, 'already_in_grove', 'alliance.leave_first');
    await tx.updatePlayer(me.id, { groveId: grove.id });
  });
  await system(ctx, grove.id, `${isolateName(me.name)} founded ${isolateName(grove.name)}!`);
  return groveView(ctx, { ...me, groveId: grove.id }, grove);
}

export async function joinGrove(ctx: ServerContext, me: Player, id: string): Promise<GroveView> {
  if (await ctx.repo.getMembership(me.id)) throw fail(409, 'already_in_grove', 'alliance.leave_first');
  checkRejoinWait(ctx, me);
  const grove = await ctx.repo.getGrove(String(id));
  if (!grove) throw fail(404, 'not_found', 'alliance.missing');
  const rows = await ctx.repo.members(grove.id);
  if (!rows.length) throw fail(404, 'not_found', 'alliance.empty');
  // EXP-05: a member the leader removed waits out the ban for this Alliance.
  const banned = await ctx.repo.groveBanUntil(grove.id, me.id);
  if (banned > ctx.now()) throw fail(403, 'unauthorized', 'alliance.removed_wait', { date: utcDate(banned, 22) });
  if (rows.length >= maxMembers(ctx)) throw fail(409, 'full', 'alliance.full');
  await ctx.repo.transaction(async (tx) => {
    // Beast Mode SEC-13 (L1): counted again under the Alliance's lock, so parallel joins cannot overfill it.
    await tx.lockPlayer(`grove:${grove.id}`);
    if ((await tx.members(grove.id)).length >= maxMembers(ctx)) throw fail(409, 'full', 'alliance.full');
    if (!(await tx.addMember({ groveId: grove.id, playerId: me.id, role: 'Member', joinedAt: ctx.now(), xp: 0 }))) throw fail(409, 'already_in_grove', 'alliance.leave_first');
    await tx.updatePlayer(me.id, { groveId: grove.id });
  });
  await system(ctx, grove.id, `${isolateName(me.name)} joined the Alliance. Say hello!`);
  return groveView(ctx, { ...me, groveId: grove.id }, grove);
}

/** `quiet`: the player is deleting their account, so the notice does not name them. */
export async function leaveGrove(ctx: ServerContext, me: Player, opts: { quiet?: boolean } = {}): Promise<void> {
  const { grove, role, joinedAt } = await requireGrove(ctx, me);
  await ctx.repo.removeMember(grove.id, me.id);
  await ctx.repo.updatePlayer(me.id, { groveId: null, groveLeftAt: ctx.now() });
  await ctx.repo.closeRequestsOf(me.id);
  // API-1: a short stay leaves no line (a leader's hand-over below is still announced).
  if (ctx.now() - joinedAt >= ALLIANCE_QUIET_LEAVE_MINUTES * MIN || role === 'Leader') await system(ctx, grove.id, opts.quiet ? 'A member left the Alliance.' : `${isolateName(me.name)} left the Alliance.`);
  if (role === 'Leader') {
    // Hand leadership to the longest-serving member.
    const rest = (await ctx.repo.members(grove.id)).sort((a, b) => (a.role === 'Elder' ? 0 : 1) - (b.role === 'Elder' ? 0 : 1) || a.joinedAt - b.joinedAt);
    if (rest[0]) {
      await ctx.repo.updateMember(grove.id, rest[0].playerId, { role: 'Leader' });
      const p = await ctx.repo.getPlayer(rest[0].playerId);
      if (p) await system(ctx, grove.id, `${isolateName(p.name)} is the new leader.`);
    }
  }
}

/**
 * POST /v1/grove/members/:id/remove (exploit audit 2026-12-20, EXP-05 / SOC-3): the leader removes a member (an
 * Elder, if one is ever named, removes Members only). The removed player keeps everything of their own, may join
 * any other Alliance at once, and may not join this one for `ALLIANCE_REMOVE_BAN_DAYS`. Their open troop request
 * closes, as when they leave.
 */
export async function removeMember(ctx: ServerContext, me: Player, playerId: unknown): Promise<GroveView> {
  const { grove, role } = await requireGrove(ctx, me);
  if (role !== 'Leader' && role !== 'Elder') throw fail(403, 'unauthorized', 'alliance.leader_removes');
  const id = String(playerId ?? '');
  if (!id || id === me.id) throw fail(404, 'not_found', 'alliance.not_in_yours');
  const target = await ctx.repo.transaction(async (tx) => {
    // The seat lock joins take (SEC-13), so a removal and a join or leave do not cross.
    await tx.lockPlayer(`grove:${grove.id}`);
    const rows = await tx.members(grove.id);
    const mine = rows.find((r) => r.playerId === me.id);
    const them = rows.find((r) => r.playerId === id);
    if (!mine || (mine.role !== 'Leader' && mine.role !== 'Elder')) throw fail(403, 'unauthorized', 'alliance.leader_removes');
    if (!them) throw fail(404, 'not_found', 'alliance.not_in_yours');
    if (them.role === 'Leader' || (mine.role === 'Elder' && them.role !== 'Member')) throw fail(403, 'unauthorized', 'alliance.leader_removes');
    await tx.removeMember(grove.id, id);
    await tx.updatePlayer(id, { groveId: null });
    await tx.closeRequestsOf(id);
    await tx.banFromGrove(grove.id, id, ctx.now() + ALLIANCE_REMOVE_BAN_DAYS * DAY);
    return tx.getPlayer(id);
  });
  if (target) await system(ctx, grove.id, `${isolateName(target.name)} was removed from the Alliance.`);
  ctx.metrics.count('tk_alliance_removals_total', {});
  return groveView(ctx, me, grove);
}

/** The player's Grove, or null when they are not in one. */
export async function myGrove(ctx: ServerContext, me: Player): Promise<GroveView | null> {
  const m = await ctx.repo.getMembership(me.id);
  const grove = m ? await ctx.repo.getGrove(m.groveId) : null;
  return grove ? groveView(ctx, me, grove) : null;
}

export async function chat(ctx: ServerContext, me: Player, after: string | undefined): Promise<ChatResponse> {
  const { grove } = await requireGrove(ctx, me);
  return chatIn(ctx, me, grove.id, after);
}

/** Chat of an Alliance or a Gang (step 63: Gangs keep their chat in the same table, under the Gang's id). */
export async function chatIn(ctx: ServerContext, me: Player, scopeId: string, after: string | undefined): Promise<ChatResponse> {
  const grove = { id: scopeId };
  const afterSeq = Number(after ?? 0) || 0;
  // API-1: with a cursor, the oldest rows after it (the next poll gets the rest); without one, the newest.
  const rows = await ctx.repo.chatAfter(grove.id, afterSeq, CHAT_PAGE, afterSeq > 0 ? 'oldest' : 'newest');
  const cursor = rows.length ? String(rows[rows.length - 1].seq) : String(afterSeq);
  // Players the caller blocked are not shown to them; hidden messages are not shown to anyone.
  const blocked = await blockedIds(ctx, me);
  const shown = rows.filter((r) => !r.playerId || !blocked.has(r.playerId)).map(chatView);
  // Compliance switches 2026-11-14 (under13-limited): an under-13 reader sees fixed phrases only.
  const messages = (await ageBandOf(ctx.repo, me.id)) === 'under13' ? withholdForReader(shown, me.id) : shown;
  return { messages, cursor, hidden: await ctx.repo.hiddenChatIds(grove.id, 100) };
}

export async function postChat(ctx: ServerContext, me: Player, text: unknown): Promise<ChatView> {
  const { grove } = await requireGrove(ctx, me);
  return postChatIn(ctx, me, grove.id, text);
}

export async function postChatIn(ctx: ServerContext, me: Player, scopeId: string, text: unknown): Promise<ChatView> {
  requireFeature(ctx, 'chat'); // Beast Mode OPS-09
  const grove = { id: scopeId };
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) throw fail(400, 'bad_request', 'chat.empty');
  if (raw.length > CHAT_MAX_CHARS) throw fail(400, 'bad_request', 'chat.too_long', { max: CHAT_MAX_CHARS });
  checkNotMuted(ctx, me);
  requireRules(ctx, me);
  // Under 13 (re-audit): the fixed phrases only, never free text.
  await checkChatAllowed(ctx, me, raw);
  // Chat is always filtered (also for players who are not under 18); the server's stronger contact check
  // (backend batch 2026-11-13, C25 / UK OSA) replaces a message that writes a link or contact around it.
  // Since 2026-11-14 the shared filterText replaces it already (the device does the same); enforceChat finds nothing more.
  const enforced = enforceChat(filterText(raw, ctx.data));
  // API-2: a message of only invisible or override characters is empty once they are removed.
  if (!enforced.text.trim()) throw fail(400, 'bad_request', 'chat.empty');
  if (enforced.removed || enforced.text === CONTACT_REMOVED) ctx.metrics.count('tk_chat_contacts_removed_total', {});
  const preset = (await ageBandOf(ctx.repo, me.id)) === 'under13' ? { presetId: presetChatId(String(raw)) } : {};
  const id = ctx.uuid();
  // Exploit audit 2026-12-20 (EXP-09 / SOC-1): the per-minute count and the write under one player lock, so
  // parallel posts cannot all pass a count made before any of them was written (Alliance and Gang chat alike).
  const row = await ctx.repo.transaction(async (tx) => {
    await tx.lockPlayer(`chat:${me.id}`);
    if ((await tx.recentChatCount(me.id, ctx.now() - MIN)) >= ctx.data.social.chatPerMinute) throw fail(429, 'cooldown', 'chat.slow');
    return tx.addChat({ id, groveId: grove.id, at: ctx.now(), playerId: me.id, name: me.name, text: enforced.text, kind: 'chat', ...preset });
  });
  return chatView(row);
}

/** Free room in the Lodge of a village the server holds (EXP-17). */
function lodgeRoom(ctx: ServerContext, file: unknown): number {
  const s = deserialize(file, ctx.data);
  return Math.max(0, reinforcementCapacity(s, ctx.data) - reinforcementHousing(s, ctx.data));
}

function requestView(r: TroopRequest, me: Player): RequestView {
  return { id: r.id, at: r.at, playerId: r.playerId, name: r.name, size: r.size, filled: r.filled, mine: r.playerId === me.id };
}

export async function requests(ctx: ServerContext, me: Player): Promise<RequestsResponse> {
  const { grove } = await requireGrove(ctx, me);
  return requestsIn(ctx, me, grove.id);
}

export async function requestsIn(ctx: ServerContext, me: Player, scopeId: string): Promise<RequestsResponse> {
  const grove = { id: scopeId };
  const blocked = await blockedIds(ctx, me);
  const list = (await ctx.repo.openRequests(grove.id, ctx.now() - ctx.data.social.requestLifetimeHours * HOUR)).filter((r) => !blocked.has(r.playerId));
  const last = await ctx.repo.lastRequestAt(me.id);
  const next = last ? last + ctx.data.social.requestCooldownMinutes * MIN : 0;
  return { requests: list.map((r) => requestView(r, me)), nextRequestAt: next > ctx.now() ? next : 0 };
}

export async function requestTroops(ctx: ServerContext, me: Player, capacity: unknown): Promise<RequestView> {
  await requireHeldVillage(ctx, me.id); // Beast Mode SEC-01
  const { grove } = await requireGrove(ctx, me);
  return requestTroopsIn(ctx, me, grove.id, capacity);
}

/** A troop request in an Alliance or a Gang. A player has one open request at a time (their Lodge is one Lodge). */
export async function requestTroopsIn(ctx: ServerContext, me: Player, scopeId: string, capacity: unknown): Promise<RequestView> {
  await requireHeldVillage(ctx, me.id); // Beast Mode SEC-01
  const grove = { id: scopeId };
  const t = ctx.now();
  const requestId = ctx.uuid();
  const lineId = ctx.uuid();
  // Exploit audit 2026-12-20 (EXP-14 / SOC-2): the cooldown, "one open request" and the write under one player
  // lock, so parallel requests open one.
  const r = await ctx.repo.transaction(async (tx) => {
    await tx.lockPlayer(`troop-request:${me.id}`);
    const last = await tx.lastRequestAt(me.id);
    if (last && t < last + ctx.data.social.requestCooldownMinutes * MIN) throw fail(429, 'cooldown', 'alliance.ask_soon');
    let size = Math.min(Math.floor(Number(capacity) || 0), maxReinforcement(me.hallLevel, ctx));
    // EXP-17 / SOC-6: a Lodge the server holds asks for its own free room, not the asker's word (a gift beyond it
    // would be lost). A village on the device keeps the asked size (the server cannot see its Lodge).
    const held = await tx.getVillage(me.id);
    if (held) size = Math.min(size, lodgeRoom(ctx, held.file));
    if (size <= 0) throw fail(400, 'bad_request', 'alliance.lodge_first');
    await tx.closeRequestsOf(me.id);
    const row: TroopRequest = { id: requestId, groveId: grove.id, playerId: me.id, name: me.name, at: t, size, filled: 0, open: true };
    await tx.addRequest(row);
    await tx.addChat({ id: lineId, groveId: grove.id, at: t, playerId: me.id, name: me.name, text: `Could anyone spare ${size} housing of warriors?`, kind: 'request' });
    return row;
  });
  return requestView(r, me);
}

export async function donate(ctx: ServerContext, me: Player, requestId: string, req: DonateRequest): Promise<DonateResponse> {
  await requireHeldVillage(ctx, me.id); // Beast Mode SEC-01
  const { grove } = await requireGrove(ctx, me);
  return donateIn(ctx, me, grove.id, requestId, req, true);
}

/** Fill a request in an Alliance (with Alliance XP) or a Gang (`xpToAlliance` false). */
export async function donateIn(ctx: ServerContext, me: Player, scopeId: string, requestId: string, req: DonateRequest, xpToAlliance: boolean): Promise<DonateResponse> {
  await requireHeldVillage(ctx, me.id); // Beast Mode SEC-01
  const grove = { id: scopeId };
  const r = await ctx.repo.getRequest(String(requestId));
  if (!r || r.groveId !== grove.id || !r.open || ctx.now() - r.at > ctx.data.social.requestLifetimeHours * HOUR) throw fail(404, 'not_found', 'alliance.request_gone');
  if (r.playerId === me.id) throw fail(400, 'bad_request', 'alliance.own_request');
  const def = troopDef(ctx, req?.troop);
  const count = Math.floor(Number(req?.count) || 0);
  const level = Math.floor(Number(req?.level) || 1);
  if (!def || count <= 0) throw fail(400, 'bad_request', 'alliance.pick_warrior');
  if (me.hallLevel < (def.unlockKeep ?? 1) || level < 1 || level > Math.min(troopLevelCapAt(me.hallLevel, ctx.data, req!.troop), def.levels.length)) throw fail(400, 'bad_request', 'army.bad_level');
  const housing = def.housing * count;
  const xp = housing * ctx.data.social.xpPerHousing;
  const donationId = ctx.uuid();
  // One transaction: the request's room, the gift, and (roadmap step 23) server-held armies on both sides.
  const updated = await ctx.repo.transaction(async (tx) => {
    // Exploit audit 2026-11-20 #8: a donor whose village lives on the device spends nothing the server can check, so
    // it may not fill a Lodge the server keeps (that gave top-level warriors from nothing every request cooldown).
    if ((await hasServerVillage(tx, r.playerId)) && !(await hasServerVillage(tx, me.id))) throw fail(404, 'no_village', 'village.on_device');
    // Security audit 2026-11-20 (S3): a donor the server keeps gives warriors at most at its own research level (the
    // level was checked only against the Keep, so level-1 warriors arrived at the Keep's cap).
    const donorRow = await tx.getVillage(me.id);
    if (donorRow && level > troopLevelOf(deserialize(donorRow.file, ctx.data), req.troop)) throw fail(400, 'bad_request', 'army.bad_level');
    // EXP-17 / SOC-6: a receiver the server holds takes only what fits its Lodge; a gift that does not fit is refused
    // before the donor's army is spent (it would be lost).
    const receiverRow = await tx.getVillage(r.playerId);
    if (receiverRow && housing > lodgeRoom(ctx, receiverRow.file)) throw fail(409, 'full', 'alliance.request_full');
    const filled = await tx.fillRequest(r.id, housing);
    if (!filled) throw fail(409, 'full', 'alliance.request_full');
    // A donor whose village the server keeps gives warriors from that real army.
    const spent = await applyServerResult(tx, ctx, me, [{ cmd: { type: 'spendDonation', troop: req.troop, count, xp: xpToAlliance ? xp : 0 }, reason: 'donation:sent' }], donationId);
    if (spent && !spent.ok) throw fail(400, 'bad_request', 'village.army_short');
    if (xpToAlliance) {
      const mine = await tx.getMembership(me.id);
      await tx.updateMember(grove.id, me.id, { xp: (mine?.xp ?? 0) + xp });
    }
    await tx.addDonation({ id: donationId, requestId: r.id, groveId: grove.id, fromId: me.id, fromName: me.name, toId: r.playerId, troop: req.troop, count, level, at: ctx.now(), delivered: false });
    await tx.addChat({ id: ctx.uuid(), groveId: grove.id, at: ctx.now(), playerId: me.id, name: me.name, text: `Sent ${count} × ${def.name} to ${r.name}.`, kind: 'donation' });
    // A receiver whose village the server keeps gets them in its Lodge now (same donation id, so the game's own copy is not added twice).
    const to = await tx.getPlayer(r.playerId);
    if (to) await applyServerResult(tx, ctx, to, [{ cmd: { type: 'receiveDonations', items: [{ id: donationId, troop: req.troop, count, fromName: me.name, level }] }, reason: 'donation:received' }], donationId);
    return filled;
  });
  ctx.push.notify(r.playerId, { type: 'donations', title: 'Warriors arrived', body: `${me.name} sent you ${count} × ${def.name}.` });
  return { request: requestView(updated, me), xp: xpToAlliance ? xp : 0 };
}

export async function inbox(ctx: ServerContext, me: Player): Promise<InboxResponse> {
  const list = await ctx.repo.undelivered(me.id);
  return { donations: list.map((d) => ({ id: d.id, at: d.at, fromName: d.fromName, troop: d.troop, count: d.count, level: d.level })) };
}

export async function ackInbox(ctx: ServerContext, me: Player, ids: unknown): Promise<void> {
  if (!Array.isArray(ids)) throw fail(400, 'bad_request', 'request.bad_ids');
  await ctx.repo.markDelivered(me.id, ids.map(String).slice(0, 200));
}
