/**
 * The Gauntlet board (REQ-B, P5-02, 2026-12-08): the week's Gauntlet results of a player, their friends and their
 * Gang mates. Every player at the same Keep attacks the same fortress that week (`sim/goalEvents.ts`
 * `gauntletBase`), so the board compares like with like and says the Keep beside each name.
 *
 * Only villages the server holds are listed: their `bountyEnd` was replayed and its battle re-simulated here, so
 * the best stars and destruction are the server's. A village kept on the device is left out (its result was never
 * checked), the player's own included (`me` is then null). Players either side blocked are left out.
 */
import { runningGoalEvent, goalProgress } from '../../src/gameplay/sim/goalEvents';
import { deserialize } from '../../src/gameplay/sim/save';
import { hallLevel } from '../../src/gameplay/sim/village';
import type { GauntletBoardEntry, GauntletBoardResponse } from '../../src/backend/net/protocol';
import type { Player } from '../repo';
import type { ServerContext } from './context';
import { fail } from './errors';

/** A friend's result is read at most this often per instance (the board is read up to 30 times a minute). */
const ENTRY_TTL_MS = 30_000;
const ENTRY_CACHE_MAX = 5_000;
const cache = new Map<string, { at: number; entry: Omit<GauntletBoardEntry, 'name' | 'me'> | null }>();

async function heldResult(ctx: ServerContext, key: string, playerId: string): Promise<Omit<GauntletBoardEntry, 'name' | 'me'> | null> {
  const k = `${key}\u0000${playerId}`;
  const now = ctx.now();
  const hit = cache.get(k);
  if (hit && now - hit.at < ENTRY_TTL_MS) return hit.entry;
  const row = await ctx.repo.getVillage(playerId);
  let entry: Omit<GauntletBoardEntry, 'name' | 'me'> | null = null;
  if (row) {
    const state = deserialize(row.file, ctx.data);
    const p = goalProgress(state, key);
    entry = { keep: hallLevel(state, ctx.data), stars: p.best, destruction: p.bestDestruction };
  }
  if (cache.size >= ENTRY_CACHE_MAX) cache.clear();
  cache.set(k, { at: now, entry });
  return entry;
}

export async function gauntletBoard(ctx: ServerContext, me: Player, key: unknown): Promise<GauntletBoardResponse> {
  const k = typeof key === 'string' ? key.slice(0, 64) : '';
  const running = k ? runningGoalEvent(k, ctx.now(), ctx.data) : null;
  if (!running || running.goal.kind !== 'gauntlet') throw fail(404, 'not_found', 'request.not_found');
  const blocked = new Set((await ctx.repo.blocksOf(me.id)).map((b) => b.blockedId));
  const ids = new Set((await ctx.repo.friendsOf(me.id)).map((f) => f.id));
  const gang = await ctx.repo.squadOf(me.id);
  if (gang) for (const m of await ctx.repo.squadMembers(gang.squadId)) ids.add(m.playerId);
  ids.delete(me.id);
  const entries: GauntletBoardEntry[] = [];
  for (const id of ids) {
    if (blocked.has(id)) continue;
    const r = await heldResult(ctx, k, id);
    if (!r || (!r.stars && !r.destruction)) continue;
    const p = await ctx.repo.getPlayer(id);
    if (!p || (await ctx.repo.blocksOf(id)).some((b) => b.blockedId === me.id)) continue;
    entries.push({ ...r, name: p.name, me: false });
  }
  const mine = await heldResult(ctx, k, me.id);
  if (mine) entries.push({ ...mine, name: me.name, me: true });
  entries.sort((a, b) => b.stars - a.stars || b.destruction - a.destruction || Number(b.me) - Number(a.me));
  return { key: k, endsAt: running.end, entries, held: Boolean(mine) };
}
