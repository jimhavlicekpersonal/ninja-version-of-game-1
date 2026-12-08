/**
 * In-process adapter: implements the game's ServerPort by calling the server
 * core directly, with no HTTP. Every value is copied through JSON on the way
 * in and out, so it behaves like the network (no shared objects). Used by
 * tests, and handy for a local sandbox of a future server.
 */
import { ComplianceRoutes } from '../src/backend/net/compliance';
import { messageParts } from '../locales/runtime';
import { ServerError, type ServerPort } from '../src/backend/net/ports';
import type { AgeRequest, RulesRequest, BattleSubmission, CommandBatch, DonateRequest, DuelLayoutRequest, DuelTicketRequest, FriendRequestBody, GangWarTicketRequest, IntentReleaseRequest, PlatformFriendsRequest, PrivacyRequest, LinkCredential, LinkProvider, PurchaseIntentRequest, PushTokenRequest, RedeemRequest, ReportRequest, UploadBaseRequest, WebCheckoutRequest } from '../src/backend/net/protocol';
import { ApiError, type ServerCore } from './core';

const wire = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export class InProcessServerAdapter implements ServerPort {
  readonly label = 'in-process';
  constructor(
    private readonly core: ServerCore,
    private token: string | null = null,
  ) {}

  hasIdentity(): boolean {
    return Boolean(this.token);
  }

  forgetIdentity(): void {
    this.token = null;
  }

  /** The player's secret, for tests that need to share it. */
  get credentials(): string | null {
    return this.token;
  }

  private async run<T>(fn: () => Promise<T> | T): Promise<T> {
    try {
      return wire(await fn());
    } catch (e) {
      if (e instanceof ApiError) throw new ServerError(e.status, e.code, e.message, e.parts ? messageParts(wire(e.parts)) : undefined);
      throw e;
    }
  }

  /**
   * A call by route, like `HttpServerAdapter.call` (compliance switches 2026-11-14: the routes in
   * `net/compliance.ts`, which the game reaches only through it). Other routes have their own methods here.
   */
  call<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
    const b = (body ?? {}) as Record<string, unknown>;
    return this.authed(async (me) => {
      const c = this.core.compliance;
      if (method === 'GET' && path === ComplianceRoutes.compliance) return c.view(me) as Promise<T>;
      if (method === 'PUT' && path === ComplianceRoutes.terms) return c.acceptTerms(me, b) as Promise<T>;
      if (method === 'PUT' && path === ComplianceRoutes.consumptionConsent) return c.setConsumptionConsent(me, b) as Promise<T>;
      if (method === 'GET' && path === ComplianceRoutes.replayPrivacy) return c.replayPrivacy(me) as Promise<T>;
      if (method === 'PUT' && path === ComplianceRoutes.replayPrivacy) return c.setReplayPrivacy(me, b) as Promise<T>;
      throw new ServerError(404, 'not_found', `No in-process route for ${method} ${path}.`);
    });
  }

  private authed<T>(fn: (me: Awaited<ReturnType<ServerCore['authenticate']>>) => Promise<T> | T): Promise<T> {
    return this.run(async () => fn(await this.core.authenticate(this.token ?? undefined)));
  }

  hello() {
    return this.run(() => this.core.hello());
  }

  balance() {
    return this.run(() => this.core.balance());
  }
  async register(name: string) {
    const r = await this.run(() => this.core.register(name));
    this.token = r.token;
    return r;
  }
  me() {
    return this.authed((me) => this.core.me(me));
  }
  // Re-audit: account protections.
  stateAge(req: AgeRequest) {
    return this.authed((me) => this.core.stateAge(me, wire(req)));
  }
  acceptRules(req: RulesRequest) {
    return this.authed((me) => this.core.acceptRules(me, wire(req)));
  }
  deletionCode() {
    return this.authed((me) => this.core.deletionCode(me));
  }
  notices() {
    return this.authed((me) => this.core.notices(me));
  }
  async markNoticesRead(ids: string[]) {
    await this.authed((me) => this.core.markNoticesRead(me, wire(ids)));
  }
  revokeOtherSessions() {
    return this.authed((me) => this.core.revokeOtherSessions(me));
  }
  // Backend A15/A16.
  authNonce() {
    return this.run(() => this.core.authNonce());
  }
  async signOutDevice() {
    await this.authed((me) => this.core.signOutDevice(me));
    this.token = null;
  }
  async rotateToken() {
    const r = await this.authed((me) => this.core.rotateToken(me));
    const old = this.token;
    this.token = r.token;
    try {
      await this.authed((me) => this.core.me(me));
      return true;
    } catch (e) {
      this.token = old;
      throw e;
    }
  }
  rename(name: string) {
    return this.authed((me) => this.core.rename(me, name));
  }
  friends() {
    return this.authed((me) => this.core.friends(me));
  }
  lookupPlayer(name: string) {
    return this.authed((me) => this.core.lookupPlayer(me, name));
  }
  playerByCode(code: string) {
    return this.authed((me) => this.core.playerByCode(me, code));
  }
  sendFriendRequest(req: FriendRequestBody) {
    return this.authed((me) => this.core.friendRequest(me, wire(req)));
  }
  async answerFriendRequest(id: string, accept: boolean) {
    await this.authed((me) => this.core.answerFriendRequest(me, id, accept));
  }
  cancelFriendRequest(id: string) {
    return this.authed((me) => this.core.cancelFriendRequest(me, id));
  }
  unfriend(playerId: string) {
    return this.authed((me) => this.core.unfriend(me, playerId));
  }
  duelTicket(req: DuelTicketRequest) {
    return this.authed((me) => this.core.duelTicket(me, wire(req)));
  }
  reportDuel(sub: BattleSubmission) {
    return this.authed((me) => this.core.reportDuel(me, wire(sub)));
  }
  duels(since = 0) {
    return this.authed((me) => this.core.duels(me, since));
  }
  async setDuelLayout(req: DuelLayoutRequest) {
    await this.authed((me) => this.core.setDuelLayout(me, wire(req)));
  }
  challenge(friendId: string) {
    return this.authed((me) => this.core.challenge(me, friendId));
  }
  challenges() {
    return this.authed((me) => this.core.challenges(me));
  }
  squad() {
    return this.authed((me) => this.core.squad(me));
  }
  createSquad(name: string) {
    return this.authed((me) => this.core.createSquad(me, name));
  }
  squadInvite(friendId: string) {
    return this.authed((me) => this.core.squadInvite(me, friendId));
  }
  answerSquadInvite(id: string, accept: boolean) {
    return this.authed((me) => this.core.answerSquadInvite(me, id, accept));
  }
  leaveSquad() {
    return this.authed((me) => this.core.leaveSquad(me));
  }
  squadLeader(playerId: string) {
    return this.authed((me) => this.core.squadLeader(me, playerId));
  }
  squadChat(after?: string) {
    return this.authed((me) => this.core.squadChat(me, after));
  }
  postSquadChat(text: string) {
    return this.authed((me) => this.core.postSquadChat(me, text));
  }
  squadRequests() {
    return this.authed((me) => this.core.squadRequests(me));
  }
  squadRequestTroops(capacity: number) {
    return this.authed((me) => this.core.squadRequestTroops(me, capacity));
  }
  squadDonate(requestId: string, req: DonateRequest) {
    return this.authed((me) => this.core.squadDonate(me, requestId, wire(req)));
  }
  gangWar() {
    return this.authed((me) => this.core.gangWar(me));
  }
  gangWarQueue() {
    return this.authed((me) => this.core.gangWarQueue(me));
  }
  gangWarCancel() {
    return this.authed((me) => this.core.gangWarCancel(me));
  }
  gangWarBase() {
    return this.authed((me) => this.core.gangWarBase(me));
  }
  gangWarTicket(req: GangWarTicketRequest) {
    return this.authed((me) => this.core.gangWarTicket(me, wire(req)));
  }
  gangWarAttack(sub: BattleSubmission) {
    return this.authed((me) => this.core.gangWarAttack(me, wire(sub)));
  }
  gangWarClaim(warId: string) {
    return this.authed((me) => this.core.gangWarClaim(me, warId));
  }
  platformFriends(req: PlatformFriendsRequest) {
    return this.authed((me) => this.core.platformFriends(me, wire(req)));
  }
  setPrivacy(req: PrivacyRequest) {
    return this.authed((me) => this.core.setPrivacy(me, wire(req)));
  }
  links() {
    return this.authed((me) => this.core.links(me));
  }
  link(provider: LinkProvider, credential: LinkCredential) {
    return this.authed((me) => this.core.link(me, wire({ provider, credential })));
  }
  unlink(provider: LinkProvider) {
    return this.authed((me) => this.core.unlink(me, provider));
  }
  async signIn(provider: LinkProvider, credential: LinkCredential, device?: string) {
    const r = await this.run(() => this.core.signIn(wire({ provider, credential, device })));
    this.token = r.token;
    return r;
  }
  async deleteAccount() {
    await this.authed((me) => this.core.deleteAccount(me));
    this.token = null;
  }
  uploadBase(req: UploadBaseRequest) {
    return this.authed((me) => this.core.uploadBase(me, wire(req)));
  }
  match() {
    return this.authed((me) => this.core.match(me));
  }
  startAttack(ticket: string, stake?: number) {
    return this.authed((me) => this.core.startAttack(me, { ticket, ...(stake !== undefined ? { stake } : {}) }));
  }
  voidAttack(ticket: string) {
    return this.authed((me) => this.core.voidAttack(me, { ticket }));
  }
  submitAttack(sub: BattleSubmission) {
    return this.authed((me) => this.core.attack(me, wire(sub)));
  }
  defenses(since: number) {
    return this.authed((me) => this.core.defenses(me, since));
  }
  powerLeaderboard(limit = 50) {
    return this.authed((me) => this.core.powerLeaderboard(me, limit));
  }
  leaderboard(limit = 50) {
    return this.authed((me) => this.core.leaderboard(me, limit));
  }
  listGroves(query = '') {
    return this.authed((me) => this.core.listGroves(me, query));
  }
  createGrove(name: string) {
    return this.authed((me) => this.core.createGrove(me, name));
  }
  joinGrove(id: string) {
    return this.authed((me) => this.core.joinGrove(me, id));
  }
  leaveGrove() {
    return this.authed((me) => this.core.leaveGrove(me));
  }
  myGrove() {
    return this.authed((me) => this.core.myGrove(me));
  }
  chat(after?: string) {
    return this.authed((me) => this.core.chat(me, after));
  }
  postChat(text: string) {
    return this.authed((me) => this.core.postChat(me, text));
  }
  requests() {
    return this.authed((me) => this.core.requests(me));
  }
  requestTroops(capacity: number) {
    return this.authed((me) => this.core.requestTroops(me, capacity));
  }
  donate(requestId: string, req: DonateRequest) {
    return this.authed((me) => this.core.donate(me, requestId, wire(req)));
  }
  inbox() {
    return this.authed((me) => this.core.inbox(me));
  }
  ackInbox(ids: string[]) {
    return this.authed((me) => this.core.ackInbox(me, wire(ids)));
  }
  async getVillage() {
    try {
      return await this.authed((me) => this.core.getVillage(me));
    } catch (e) {
      if (e instanceof ServerError && e.code === 'no_village') return null;
      throw e;
    }
  }
  startVillage() {
    return this.authed((me) => this.core.startVillage(me));
  }
  importVillage(file: unknown) {
    return this.authed((me) => this.core.importVillage(me, wire({ file })));
  }
  sendCommands(batch: CommandBatch) {
    return this.authed((me) => this.core.villageCommands(me, wire(batch)));
  }
  ledger(limit = 50) {
    return this.authed((me) => this.core.ledger(me, limit));
  }
  purchaseIntent(req: PurchaseIntentRequest) {
    return this.authed((me) => this.core.purchaseIntent(me, wire(req)));
  }
  releaseIntent(req: IntentReleaseRequest) {
    return this.authed((me) => this.core.releaseIntent(me, wire(req)));
  }
  redeem(req: RedeemRequest) {
    return this.authed((me) => this.core.redeem(me, wire(req)));
  }
  purchaseHistory() {
    return this.authed((me) => this.core.purchaseHistory(me));
  }
  webCheckout(req: WebCheckoutRequest) {
    return this.authed((me) => this.core.webCheckout(me, wire(req)));
  }
  webCheckoutStatus(transactionId: string) {
    return this.authed((me) => this.core.webCheckoutStatus(me, transactionId));
  }
  webPrices() {
    return this.authed(() => this.core.webPrices(null));
  }
  async putPushToken(req: PushTokenRequest) {
    await this.authed((me) => this.core.putPushToken(me, wire(req)));
  }
  async deletePushToken(token: string) {
    await this.authed((me) => this.core.deletePushToken(me, token));
  }
  report(req: ReportRequest) {
    return this.authed((me) => this.core.report(me, wire(req)));
  }
  block(playerId: string) {
    return this.authed((me) => this.core.block(me, playerId));
  }
  unblock(playerId: string) {
    return this.authed((me) => this.core.unblock(me, playerId));
  }
  blocks() {
    return this.authed((me) => this.core.blocks(me));
  }
  raid() {
    return this.authed((me) => this.core.raid(me));
  }
  raidTicket(target: number) {
    return this.authed((me) => this.core.raidTicket(me, target));
  }
  submitRaidAttack(sub: BattleSubmission) {
    return this.authed((me) => this.core.raidAttack(me, wire(sub)));
  }
  claimRaid(week: number) {
    return this.authed((me) => this.core.claimRaid(me, week));
  }
}
