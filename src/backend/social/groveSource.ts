/**
 * The Grove screen's port. GroveUi renders a GroveSnapshot and calls these
 * actions; it does not know whether the Grove is the offline bot Grove
 * (LocalGroveSource) or a real Grove on a server (RemoteGroveSource).
 */
import { isolateName } from '../../gameplay/sim/social/names';
import type { BattleSetup } from '../../gameplay/sim/battle/types';
import type { Connection } from '../net/connection';
import type { RaidBattle } from './raidBattle';
import { ServerError } from '../net/ports';
import type { BlockView, ChatView, GroveView, GroveSummary, RaidView, ReportReason, RequestView } from '../net/protocol';
import { troopLevels } from '../../gameplay/sim/research';
import { mixSeed } from '../../gameplay/sim/rng';
import { canRequest, generateGrove, groveLevel, isOnline, reinforcementCapacity, reinforcementHousing } from '../../gameplay/sim/social/grove';
import { attacksLeft, enemyGrove, raidPhase, raidScore } from '../../gameplay/sim/social/groveRaid';
import { battleLoadout, hallLevel } from '../../gameplay/sim/village';
import type { BaseLayout } from '../../gameplay/sim/battle/types';
import type { GameController } from '../../gameplay/control/controller';

export type ChatKind = 'chat' | 'request' | 'donation' | 'system';
export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

export interface GroveMemberRow {
  id: string;
  name: string;
  role: string;
  hall: number;
  trophies: number;
  online: boolean;
  you: boolean;
  /** The player blocked this member (their messages and requests are hidden). */
  blocked: boolean;
  /** Exploit audit 2026-12-20 (EXP-05): the player may remove this member (the leader, on a server that offers it). */
  removable?: boolean;
}

export interface GroveChatRow {
  presetId?: number;
  /** Compliance switches 2026-11-14: free text from another player, withheld from an under-13 reader. */
  withheld?: true;
  /** Blueprint API-3 (release audit INT-08): this player's own message, hidden by moderation; shown to them as a notice. */
  moderated?: true;
  id: string;
  /** Empty for system messages. */
  who: string;
  /** The author's player id, for report and block (real players only; '' otherwise). */
  fromId: string;
  mine: boolean;
  text: string;
  at: number;
  kind: ChatKind;
}

export interface GroveRequestRow {
  id: string;
  name: string;
  size: number;
  filled: number;
}

export interface GroveRaidSnapshot {
  phase: 'upcoming' | 'live' | 'ended';
  week: number;
  end: number;
  nextStart: number;
  /** False when the player joined after this raid started (online only). */
  eligible: boolean;
  enemyName: string | null;
  bases: { index: number; name: string; hall: number; stars: number }[];
  ours: number;
  theirs: number;
  attacksLeft: number;
}

export interface GroveSnapshot {
  kind: 'local' | 'online';
  /** Waiting for the first answer from the server. */
  loading: boolean;
  /** The server could not be reached (online only). */
  error: string | null;
  joined: boolean;
  /** Groves to join (online, not in a Grove). */
  listings: GroveSummary[];
  name: string;
  color: string;
  level: number;
  xp: number;
  maxMembers: number;
  members: GroveMemberRow[];
  chat: GroveChatRow[];
  requests: GroveRequestRow[];
  ask: { ok: boolean; message: string; readyAt?: number };
  raid: GroveRaidSnapshot;
  canLeave: boolean;
  /** Report and block are offered (real players on a server that supports them; never for bot Alliances). */
  moderation: boolean;
  /** Players this player blocked. */
  blocked: { id: string; name: string }[];
}

/** Whom a report is about: a player, and the message when it is about one. */
export interface ReportTarget {
  playerId: string;
  name: string;
  messageId?: string;
}

export type { RaidBattle } from './raidBattle';

export interface GroveSource {
  readonly kind: 'local' | 'online';
  snapshot(): GroveSnapshot;
  subscribe(fn: () => void): () => void;
  /** Live updates while the Grove screen is open; returns a function that stops them. */
  watch(): () => void;
  search(query: string): Promise<void>;
  join(id?: string): Promise<ActionResult>;
  create(name: string): Promise<ActionResult>;
  leave(): Promise<ActionResult>;
  /** Exploit audit 2026-12-20 (EXP-05): the leader removes a member (online only). */
  remove(playerId: string): Promise<ActionResult>;
  send(text: string): Promise<ActionResult>;
  ask(): Promise<ActionResult>;
  donate(requestId: string, troop: string): Promise<ActionResult>;
  raidBattle(target: number): Promise<RaidBattle | { error: string }>;
  /** Report a message or a player to the moderators, optionally blocking them too. */
  report(target: ReportTarget, reason: ReportReason, alsoBlock: boolean, note?: string): Promise<ActionResult>;
  block(playerId: string): Promise<ActionResult>;
  unblock(playerId: string): Promise<ActionResult>;
}

const sub = (set: Set<() => void>, fn: () => void) => {
  set.add(fn);
  return () => {
    set.delete(fn);
  };
};

// -------------------------------------------------------------------- local

/** The offline Grove: bot members generated from the village seed (sim/social). */
export class LocalGroveSource implements GroveSource {
  readonly kind = 'local' as const;
  constructor(private readonly c: GameController) {}

  snapshot(): GroveSnapshot {
    const s = this.c.state;
    const gd = this.c.data;
    const now = this.c.now();
    const hl = hallLevel(s, gd);
    const grove = generateGrove(s.grove.seed, gd);
    const names = grove.members.map((m) => m.name);
    const members: GroveMemberRow[] = grove.members.map((m, i) => ({
      id: `m${i}`,
      name: m.name,
      role: m.role,
      hall: Math.max(1, Math.min(gd.hall.levels.length, hl + m.hallOffset)),
      trophies: Math.max(0, s.trophies + m.trophyOffset),
      online: isOnline(m, now),
      you: false,
      blocked: false,
    }));
    members.push({ id: 'you', name: 'You', role: 'Member', hall: hl, trophies: s.trophies, online: true, you: true, blocked: false });
    members.sort((a, b) => b.trophies - a.trophies);
    const p = raidPhase(now, gd);
    let raid: GroveRaidSnapshot = { phase: p.phase, week: p.week, end: p.end, nextStart: p.nextStart, eligible: true, enemyName: null, bases: [], ours: 0, theirs: 0, attacksLeft: 0 };
    if (s.grove.joined && p.phase === 'live') {
      const enemy = enemyGrove(s.grove.seed, p.week, hl, gd);
      const score = raidScore(s, p.week, now, hl, gd);
      raid = { ...raid, enemyName: enemy.name, bases: enemy.bases.map((b, i) => ({ index: i, name: b.name, hall: b.hallLevel, stars: score.enemyBaseStars[i] })), ours: score.ours, theirs: score.theirs, attacksLeft: attacksLeft(s, p.week, gd) };
    }
    return {
      kind: 'local',
      loading: false,
      error: null,
      joined: s.grove.joined,
      listings: [],
      name: grove.name,
      color: grove.color,
      level: groveLevel(s.grove.xp, gd),
      xp: s.grove.xp,
      maxMembers: grove.members.length + 1,
      members,
      chat: s.grove.chat.slice(-50).map((m, i) => ({ id: `${m.at}:${i}`, who: m.from === -1 ? 'You' : m.from === -2 ? '' : names[m.from] ?? 'Friend', fromId: '', mine: m.from === -1, text: m.text, at: m.at, kind: m.kind })),
      requests: s.grove.requests.map((r) => ({ id: r.id, name: names[r.member] ?? 'Friend', size: r.size, filled: r.donated })),
      ask: canRequest(s, now, gd),
      raid,
      canLeave: false,
      // The offline Alliance is bots with canned lines: nothing for a moderator to see.
      moderation: false,
      blocked: [],
    };
  }

  subscribe(fn: () => void): () => void {
    return this.c.subscribe(fn);
  }

  watch(): () => void {
    return () => undefined;
  }

  async search(): Promise<void> {}

  private run(cmd: Parameters<GameController['dispatch']>[0], okMessage?: string): ActionResult {
    const r = this.c.dispatch(cmd);
    return r.ok ? { ok: true, message: okMessage } : { ok: false, message: r.message };
  }

  async join(): Promise<ActionResult> {
    return this.run({ type: 'joinGrove' });
  }
  async create(): Promise<ActionResult> {
    return this.run({ type: 'joinGrove' });
  }
  async leave(): Promise<ActionResult> {
    return { ok: false, message: 'Offline Alliances cannot be left.' };
  }
  async remove(): Promise<ActionResult> {
    return { ok: false, message: 'Computer clan members cannot be removed.' };
  }
  async send(text: string): Promise<ActionResult> {
    return this.run({ type: 'chat', text });
  }
  async ask(): Promise<ActionResult> {
    return this.run({ type: 'requestTroops' }, 'Request sent! Friends will send warriors soon.');
  }
  async donate(requestId: string, troop: string): Promise<ActionResult> {
    return this.run({ type: 'donate', requestId, troop, count: 1 });
  }

  async report(_target: ReportTarget, _reason: ReportReason, _alsoBlock: boolean): Promise<ActionResult> {
    return { ok: false, message: 'The offline Alliance is bots: there is nobody to report.' };
  }
  async block(_playerId: string): Promise<ActionResult> {
    return { ok: false, message: 'The offline Alliance is bots: there is nobody to block.' };
  }
  async unblock(_playerId: string): Promise<ActionResult> {
    return { ok: true };
  }

  async raidBattle(target: number): Promise<RaidBattle | { error: string }> {
    const c = this.c;
    const p = raidPhase(c.now(), c.data);
    if (p.phase !== 'live') return { error: 'The Alliance War is not running.' };
    const enemy = enemyGrove(c.state.grove.seed, p.week, hallLevel(c.state, c.data), c.data);
    const base = enemy.bases[target];
    if (!base) return { error: 'No such enemy base.' };
    const done = c.state.grove.raid?.week === p.week ? c.state.grove.raid.attacks.length : 0;
    const setup: BattleSetup = { seed: mixSeed(c.state.grove.seed, p.week * 1000 + target + done * 97 + 1), base, ...battleLoadout(c.state, c.data), infiltration: true };
    const at = c.now();
    return { setup, enemyName: enemy.name, target, finish: (deployments, endTick) => c.finishGroveBattle(target, setup, deployments, endTick, base.name, at) };
  }
}

// -------------------------------------------------------------------- remote

const ONLINE_WINDOW_MS = 10 * 60_000;
/** Alliance polling (audit R04): the healthy rate, how often a poll is a full refresh, and the slowest backoff. */
const POLL_MS = 4000;
const POLL_FULL_EVERY = 5;
const POLL_MAX_MS = 60_000;

/** A real Grove on the multiplayer server. Village-side effects (troops, XP) go through commands. */
export class RemoteGroveSource implements GroveSource {
  readonly kind = 'online' as const;
  private readonly listeners = new Set<() => void>();
  private loaded = false;
  private error: string | null = null;
  private grove: GroveView | null = null;
  private listings: GroveSummary[] = [];
  private chatRows: ChatView[] = [];
  private cursor: string | undefined;
  private reqs: RequestView[] = [];
  private nextRequestAt = 0;
  private raidView: RaidView | null = null;
  private blockedList: BlockView[] = [];
  /** Messages removed by moderation, or reported by this player (hidden for them at once). */
  private removed = new Set<string>();
  /** Messages the server reports hidden by moderation (their author is told, API-3). */
  private moderated = new Set<string>();

  constructor(
    private readonly c: GameController,
    private readonly conn: Connection,
  ) {}

  private get port() {
    if (!this.conn.port) throw new Error('No server configured.');
    return this.conn.port;
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  subscribe(fn: () => void): () => void {
    const a = sub(this.listeners, fn);
    const b = this.c.subscribe(fn);
    return () => {
      a();
      b();
    };
  }

  /** Reload everything (or just the fast-changing parts). */
  async refresh(full = true): Promise<void> {
    try {
      if (!this.conn.online) await this.conn.sync();
      if (!this.conn.online) throw new Error(this.conn.lastError || 'Cannot reach the server right now.');
      if (full && this.moderation) this.blockedList = (await this.port.blocks()).blocked;
      if (full || !this.grove) {
        this.grove = await this.port.myGrove();
        if (!this.grove) {
          this.chatRows = [];
          this.cursor = undefined;
          this.listings = (await this.port.listGroves()).groves;
        }
      }
      if (this.grove) {
        const ch = await this.port.chat(this.cursor);
        for (const id of ch.hidden ?? []) {
          this.removed.add(id);
          this.moderated.add(id);
        }
        this.chatRows = [...this.chatRows, ...ch.messages].slice(-100);
        this.cursor = ch.cursor;
        const rq = await this.port.requests();
        this.reqs = rq.requests;
        this.nextRequestAt = rq.nextRequestAt;
        if (full || !this.raidView) this.raidView = await this.port.raid();
      }
      this.error = null;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
    this.loaded = true;
    this.emit();
  }

  /**
   * Live updates while the Grove screen is open. Visible and healthy: chat and
   * requests every 4 s, everything every 5th poll (20 s), as before. The next
   * poll waits for the previous one, so a slow network never stacks requests.
   * Hidden: no polling at all; a full refresh as soon as the page is visible
   * again. Failures back off exponentially (8, 16, 32 s … up to 60 s, with
   * jitter); a slow answer stretches the next wait to twice its time. The
   * first good answer, the page becoming visible or the device coming back
   * online returns to the normal rate (audit R04).
   */
  watch(): () => void {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let n = 0;
    let failures = 0;
    /** Set when a poll was skipped while hidden (or asked for during one): run it as soon as possible. */
    let wanted: boolean | null = null;
    const doc = (globalThis as { document?: { visibilityState?: string; hidden?: boolean; addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void } }).document;
    const win = globalThis as { addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void };
    const hidden = () => Boolean(doc && (doc.visibilityState === 'hidden' || doc.hidden === true));

    const schedule = (ms: number) => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        n++;
        void poll(n % POLL_FULL_EVERY === 0);
      }, ms);
    };

    const poll = async (full: boolean): Promise<void> => {
      if (stopped) return;
      if (inFlight) {
        // One request chain at a time; the running one schedules the next.
        wanted = Boolean(wanted) || full;
        return;
      }
      if (hidden()) {
        wanted = true; // resume with a full refresh when visible
        return;
      }
      inFlight = true;
      const started = Date.now();
      await this.refresh(full);
      const took = Date.now() - started;
      inFlight = false;
      if (stopped) return;
      if (hidden()) {
        wanted = true; // paused: no requests while nobody can see the screen
        return;
      }
      if (wanted !== null) {
        const f = wanted;
        wanted = null;
        void poll(f);
        return;
      }
      if (this.error) {
        failures++;
        const backoff = Math.min(POLL_MAX_MS, POLL_MS * 2 ** failures);
        schedule(Math.round(backoff * (0.85 + Math.random() * 0.3)));
      } else {
        failures = 0;
        schedule(took > POLL_MS / 2 ? Math.min(POLL_MAX_MS, took * 2) : POLL_MS - took);
      }
    };

    const wake = () => {
      if (stopped || hidden()) return;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      const full = (wanted ?? false) || failures > 0;
      wanted = null;
      void poll(full);
    };
    const onVisibility = () => {
      if (hidden()) {
        // Stop the pending poll; the next one is a full refresh when the screen is seen again.
        if (timer) clearTimeout(timer);
        timer = null;
        wanted = true;
      } else if (wanted !== null && !inFlight) wake();
    };
    const onOnline = () => {
      if (failures > 0 && !inFlight) wake();
    };
    doc?.addEventListener?.('visibilitychange', onVisibility);
    win.addEventListener?.('online', onOnline);

    void poll(true);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      doc?.removeEventListener?.('visibilitychange', onVisibility);
      win.removeEventListener?.('online', onOnline);
    };
  }

  snapshot(): GroveSnapshot {
    const s = this.c.state;
    const gd = this.c.data;
    const now = this.c.now();
    const g = this.grove;
    const meId = g?.you.id ?? this.conn.player?.id ?? '';
    const free = reinforcementCapacity(s, gd) - reinforcementHousing(s, gd);
    let ask: GroveSnapshot['ask'] = { ok: true, message: '' };
    if (reinforcementCapacity(s, gd) <= 0) ask = { ok: false, message: 'Build an Alliance Lodge to receive warriors.' };
    else if (free <= 0) ask = { ok: false, message: 'Your Alliance Lodge is full.' };
    else if (this.reqs.some((r) => r.mine)) ask = { ok: false, message: 'Your request is still open.' };
    else if (this.nextRequestAt > now) ask = { ok: false, message: 'You can ask again soon.', readyAt: this.nextRequestAt };
    const blocked = new Set(this.blockedList.map((b) => b.id));
    const rv = this.raidView;
    const p = raidPhase(now, gd);
    const raid: GroveRaidSnapshot = rv
      ? {
          phase: rv.phase,
          week: rv.week,
          end: rv.end,
          nextStart: rv.nextStart,
          eligible: rv.eligible,
          enemyName: rv.opponent?.name ?? null,
          bases: (rv.opponent?.members ?? []).map((m) => ({ index: m.index, name: m.name, hall: m.hallLevel, stars: rv.enemyBaseStars[m.index] ?? 0 })),
          ours: rv.ours,
          theirs: rv.theirs,
          attacksLeft: rv.attacksLeft,
        }
      : { phase: p.phase, week: p.week, end: p.end, nextStart: p.nextStart, eligible: true, enemyName: null, bases: [], ours: 0, theirs: 0, attacksLeft: 0 };
    return {
      kind: 'online',
      loading: !this.loaded,
      error: this.error,
      joined: Boolean(g),
      listings: this.listings,
      name: g?.name ?? '',
      color: g?.color ?? '#5ccf4a',
      level: groveLevel(s.grove.xp, gd),
      xp: s.grove.xp,
      maxMembers: g?.maxMembers ?? gd.social.membersMax,
      members: (g?.members ?? []).map((m) => ({ id: m.id, name: m.id === meId ? `${isolateName(m.name)} (you)` : m.name, role: m.role, hall: m.hallLevel, trophies: m.trophies, online: m.id === meId || now - (m.lastSeenAt ?? -Infinity) < ONLINE_WINDOW_MS, you: m.id === meId, blocked: blocked.has(m.id), removable: this.canRemove && m.id !== meId && m.role !== 'Leader' && (g?.you.role === 'Leader' || (g?.you.role === 'Elder' && m.role === 'Member')) })),
      // Blocked players and removed messages disappear at once (the server also leaves them out from now on).
      // API-3: the author's own message hidden by moderation stays in their list as a notice (its text is not shown).
      chat: this.chatRows
        .filter((m) => (!this.removed.has(m.id) || (m.from?.id === meId && this.moderated.has(m.id))) && !(m.from && blocked.has(m.from.id)))
        .map((m) => ({ id: m.id, who: m.from ? (m.from.id === meId ? 'You' : m.from.name) : '', presetId: m.presetId, ...(m.withheld ? { withheld: true as const } : {}), ...(m.from?.id === meId && this.moderated.has(m.id) ? { moderated: true as const } : {}), fromId: m.from?.id ?? '', mine: m.from?.id === meId, text: m.text, at: m.at, kind: m.kind })),
      requests: this.reqs.filter((r) => !r.mine && !blocked.has(r.playerId)).map((r) => ({ id: r.id, name: r.name, size: r.size, filled: r.filled })),
      ask,
      raid,
      canLeave: Boolean(g),
      moderation: this.moderation,
      blocked: this.blockedList.map((b) => ({ id: b.id, name: b.name })),
    };
  }

  /** The server lets a leader remove members (exploit audit 2026-12-20, EXP-05). */
  private get canRemove(): boolean {
    return Boolean(this.conn.server?.features.includes('alliance-remove'));
  }

  /** The server takes reports and blocks (servers from before roadmap step 15 do not). */
  private get moderation(): boolean {
    return Boolean(this.conn.server?.features.includes('reports'));
  }

  report(target: ReportTarget, reason: ReportReason, alsoBlock: boolean, note?: string): Promise<ActionResult> {
    const thanks = `Thanks. A moderator will look at it.${alsoBlock ? ` You won't see ${target.name}'s messages any more.` : ''}`;
    return this.act(async () => {
      await this.port.report({ kind: target.messageId ? 'chat' : 'player', messageId: target.messageId, playerId: target.playerId, reason, note, block: alsoBlock });
      if (target.messageId) this.removed.add(target.messageId);
    }, thanks);
  }

  block(playerId: string): Promise<ActionResult> {
    return this.act(() => this.port.block(playerId), "Blocked. You won't see their messages or warrior requests.");
  }

  unblock(playerId: string): Promise<ActionResult> {
    return this.act(() => this.port.unblock(playerId), 'Unblocked.');
  }

  private async act(fn: () => Promise<unknown>, okMessage?: string): Promise<ActionResult> {
    try {
      await fn();
      return { ok: true, message: okMessage };
    } catch (e) {
      return { ok: false, message: e instanceof ServerError || e instanceof Error ? e.message : String(e) };
    } finally {
      await this.refresh(true);
    }
  }

  async search(query: string): Promise<void> {
    try {
      this.listings = (await this.port.listGroves(query)).groves;
      this.error = null;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
    this.emit();
  }

  join(id?: string): Promise<ActionResult> {
    if (!id) return Promise.resolve({ ok: false, message: 'Pick an Alliance to join.' });
    return this.act(async () => {
      await this.port.joinGrove(id);
      await this.conn.sync();
    });
  }

  /** An empty name asks the server to pick one (players under 13, exploit audit 2026-12-20 EXP-10). */
  create(name: string): Promise<ActionResult> {
    if (name.trim().length < 2 && !(name === '' && this.c.state.profile.ageBand === 'under13')) return Promise.resolve({ ok: false, message: 'Give your Alliance a name.' });
    return this.act(async () => {
      await this.port.createGrove(name);
      await this.conn.sync();
    });
  }

  leave(): Promise<ActionResult> {
    return this.act(async () => {
      await this.port.leaveGrove();
      this.chatRows = [];
      this.cursor = undefined;
      this.raidView = null;
      await this.conn.sync();
    });
  }

  remove(playerId: string): Promise<ActionResult> {
    return this.act(() => this.port.removeGroveMember(playerId));
  }

  send(text: string): Promise<ActionResult> {
    if (!text.trim()) return Promise.resolve({ ok: false, message: 'Type a message first.' });
    return this.act(() => this.port.postChat(text));
  }

  ask(): Promise<ActionResult> {
    const s = this.c.state;
    const free = reinforcementCapacity(s, this.c.data) - reinforcementHousing(s, this.c.data);
    const snap = this.snapshot();
    if (!snap.ask.ok) return Promise.resolve({ ok: false, message: snap.ask.message });
    return this.act(() => this.port.requestTroops(free), 'Request sent! Friends will send warriors when they can.');
  }

  donate(requestId: string, troop: string): Promise<ActionResult> {
    const s = this.c.state;
    if ((s.army[troop] ?? 0) < 1) return Promise.resolve({ ok: false, message: 'Not enough of that warrior.' });
    const level = troopLevels(s, this.c.data)[troop] ?? 1;
    return this.act(async () => {
      const r = await this.port.donate(requestId, { troop, count: 1, level });
      // The server accepted: the troop leaves our army and we earn the XP.
      this.c.dispatch({ type: 'spendDonation', troop, count: 1, xp: r.xp });
    });
  }

  async raidBattle(target: number): Promise<RaidBattle | { error: string }> {
    try {
      const t = await this.port.raidTicket(target);
      const c = this.c;
      const base: BaseLayout = t.base;
      // The server issues the seed and re-simulates with it (an older server sends none: pick one).
      const seed = typeof t.seed === 'number' ? t.seed >>> 0 : mixSeed(c.state.seed, Math.floor(c.now() / 1000) ^ target);
      const setup: BattleSetup = { seed, base, ...battleLoadout(c.state, c.data), infiltration: true };
      const enemyName = this.raidView?.opponent?.name ?? 'Enemy Alliance';
      const at = c.now();
      return {
        setup,
        enemyName,
        target,
        ticket: t.ticket,
        finish: (deployments, endTick) => {
          const out = c.finishRemoteGroveBattle(target, setup, deployments, endTick, base.name, at);
          if (!out) return null;
          void this.conn.report('raid', { ticket: t.ticket, seed: setup.seed, army: setup.army, levels: setup.levels, reinforcements: setup.reinforcements, ...(setup.hero ? { hero: setup.hero } : {}), deployments, endTick, clientHash: out.record.result.hash }).then(() => this.refresh(true));
          return out;
        },
      };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }
}
